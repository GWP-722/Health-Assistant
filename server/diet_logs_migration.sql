-- ============================================================
-- 第5周：饮食记录表（diet_logs）v2 迁移
-- 在 Supabase Dashboard → SQL Editor 中粘贴全部内容执行
-- https://dheotibznojwztvfcjiq.supabase.co
-- ============================================================

-- 新增 session_id 列（如果表已存在则 ALTER，否则 CREATE）
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.columns WHERE table_name='diet_logs' AND column_name='session_id') THEN
    RAISE NOTICE 'session_id 列已存在，跳过';
  ELSE
    ALTER TABLE diet_logs ADD COLUMN session_id UUID REFERENCES sessions(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS idx_diet_logs_session ON diet_logs(session_id);
  END IF;
END $$;

-- ============================================================
-- 如果表尚不存在，创建完整表（含 session_id）
-- ============================================================
CREATE TABLE IF NOT EXISTS diet_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  meal_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  meal_type  TEXT NOT NULL CHECK (meal_type IN ('早餐', '午餐', '晚餐', '加餐')),
  food_name  TEXT NOT NULL,
  calories   NUMERIC NOT NULL,
  protein    NUMERIC DEFAULT 0,
  carbs      NUMERIC DEFAULT 0,
  fat        NUMERIC DEFAULT 0,
  notes      TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diet_logs_user_date ON diet_logs(user_id, meal_date DESC);
CREATE INDEX IF NOT EXISTS idx_diet_logs_created ON diet_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_diet_logs_session ON diet_logs(session_id);

-- ============================================================
-- 添加 source 列（区分手动记录 manual / 聊天AI记录 chat）
-- ============================================================
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.columns WHERE table_name='diet_logs' AND column_name='source') THEN
    RAISE NOTICE 'source 列已存在，跳过';
  ELSE
    ALTER TABLE diet_logs ADD COLUMN source TEXT DEFAULT 'manual' CHECK (source IN ('manual', 'chat'));
    -- 将已有 session_id 不为空的记录标记为 chat 来源
    UPDATE diet_logs SET source = 'chat' WHERE session_id IS NOT NULL;
    RAISE NOTICE 'source 列已添加，chat 记录已回填';
  END IF;
END $$;

-- ============================================================
-- 添加 quantity 列（如果尚不存在）
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM information_schema.columns WHERE table_name='diet_logs' AND column_name='quantity') THEN
    ALTER TABLE diet_logs ADD COLUMN quantity TEXT DEFAULT '';
  END IF;
END $$;

-- 注意：后端使用 service_role key 访问，绕过 RLS
-- 所有权限控制在后端中间件层完成
