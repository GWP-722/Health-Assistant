-- ============================================================
-- 健康饮食助手 - Supabase 建表 SQL
-- 在 Supabase Dashboard → SQL Editor 中执行
-- https://dheotibznojwztvfcjiq.supabase.co
-- ============================================================

-- 启用 uuid 扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. profiles（用户身份档案表）
-- ============================================================
CREATE TABLE IF NOT EXISTS profiles (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username    TEXT UNIQUE NOT NULL CHECK (char_length(username) BETWEEN 2 AND 20),
  email       TEXT UNIQUE NOT NULL CHECK (email ~* '^.+@.+\..+$'),
  password    TEXT NOT NULL,
  nickname    TEXT DEFAULT '',
  gender      TEXT DEFAULT '' CHECK (gender IN ('male', 'female', 'other', '')),
  age         INTEGER CHECK (age BETWEEN 1 AND 120),
  height      NUMERIC CHECK (height BETWEEN 50 AND 250),
  weight      NUMERIC CHECK (weight BETWEEN 20 AND 300),
  health_goal TEXT DEFAULT '' CHECK (health_goal IN ('lose_weight','gain_muscle','maintain','healthy_eating','')),
  allergies   TEXT[] DEFAULT '{}',
  preferences JSONB DEFAULT '{"favoriteFlavors":[],"dislikedFoods":[],"dietType":""}',
  is_active   BOOLEAN DEFAULT true,
  last_login  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- 自动更新 updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 2. user_preferences（饮食偏好与目标表）
-- ============================================================
CREATE TABLE IF NOT EXISTS user_preferences (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             UUID UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  favorite_foods      TEXT[] DEFAULT '{}',
  disliked_foods      TEXT[] DEFAULT '{}',
  dietary_restrictions TEXT[] DEFAULT '{}',
  taste_preference    TEXT DEFAULT '',
  diet_style          TEXT DEFAULT '',
  staple_foods        TEXT[] DEFAULT '{}',
  protein_sources     TEXT[] DEFAULT '{}',
  vegetables          TEXT[] DEFAULT '{}',
  primary_goal        TEXT DEFAULT '' CHECK (primary_goal IN ('weight_loss','muscle_gain','balanced','')),
  target_weight       NUMERIC,
  goal_timeline       TEXT DEFAULT '',
  daily_calorie_target INTEGER DEFAULT 2000,
  macro_ratio         TEXT DEFAULT 'carb50_protein25_fat25',
  meals_per_day       INTEGER DEFAULT 3,
  has_breakfast       BOOLEAN DEFAULT true,
  common_questions    TEXT[] DEFAULT '{}',
  created_at          TIMESTAMPTZ DEFAULT now(),
  updated_at          TIMESTAMPTZ DEFAULT now()
);

CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON user_preferences
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 3. sessions（会话表）
-- ============================================================
CREATE TABLE IF NOT EXISTS sessions (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title      TEXT DEFAULT '新对话' CHECK (char_length(title) <= 50),
  pinned     BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_pinned ON sessions(user_id, pinned DESC, updated_at DESC);

CREATE TRIGGER trg_sessions_updated_at
  BEFORE UPDATE ON sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 4. chat_histories（聊天历史表）
-- ============================================================
CREATE TABLE IF NOT EXISTS chat_histories (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id   UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role         TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content      TEXT NOT NULL,
  intent       TEXT,
  match_method TEXT CHECK (match_method IN ('regex','ai','general',null)),
  has_image    BOOLEAN DEFAULT false,
  created_at   TIMESTAMPTZ DEFAULT now(),
  updated_at   TIMESTAMPTZ DEFAULT now()
);

-- 为已存在的表添加 has_image 列（幂等操作）
DO $$ BEGIN
  ALTER TABLE chat_histories ADD COLUMN IF NOT EXISTS has_image BOOLEAN DEFAULT false;
END $$;

CREATE INDEX IF NOT EXISTS idx_chat_histories_session ON chat_histories(user_id, session_id, created_at);

CREATE TRIGGER trg_chat_histories_updated_at
  BEFORE UPDATE ON chat_histories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 5. diet_logs（每日饮食记录 — 统一表，手动记录+聊天AI记录合一）
-- ============================================================
CREATE TABLE IF NOT EXISTS diet_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  meal_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  meal_type  TEXT NOT NULL DEFAULT '加餐' CHECK (meal_type IN ('早餐', '午餐', '晚餐', '加餐')),
  food_name  TEXT NOT NULL,
  quantity   TEXT DEFAULT '',
  calories   NUMERIC DEFAULT 0,
  protein    NUMERIC DEFAULT 0,
  carbs      NUMERIC DEFAULT 0,
  fat        NUMERIC DEFAULT 0,
  notes      TEXT DEFAULT '',
  source     TEXT DEFAULT 'manual' CHECK (source IN ('manual', 'chat')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diet_logs_user_date ON diet_logs(user_id, meal_date DESC);
CREATE INDEX IF NOT EXISTS idx_diet_logs_created ON diet_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_diet_logs_session ON diet_logs(session_id);

-- ============================================================
-- 6. memory_summaries（长期记忆摘要）
-- ============================================================
CREATE TABLE IF NOT EXISTS memory_summaries (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           UUID UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  week_start        DATE,
  week_end          DATE,
  recorded_days     INTEGER DEFAULT 0,
  total_records     INTEGER DEFAULT 0,
  avg_calories      TEXT DEFAULT '暂无数据',
  top_foods         TEXT[] DEFAULT '{}',
  feedback_summary  TEXT DEFAULT '暂无反馈',
  corrections       JSONB DEFAULT '[]',
  safety_records    JSONB DEFAULT '[]',
  recent_diet_summary JSONB DEFAULT '{"avgDailyCalories":0,"topFoods":[],"totalRecords":0}',
  last_sync         TIMESTAMPTZ DEFAULT now(),
  created_at        TIMESTAMPTZ DEFAULT now(),
  updated_at        TIMESTAMPTZ DEFAULT now()
);

CREATE TRIGGER trg_memory_summaries_updated_at
  BEFORE UPDATE ON memory_summaries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- 7. feedbacks（用户反馈记录表）
-- ============================================================
CREATE TABLE IF NOT EXISTS feedbacks (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('up','down')),
  message    TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feedbacks_user ON feedbacks(user_id, created_at DESC);

-- ============================================================
-- 8. safety_logs（安全风险日志）
-- ============================================================
CREATE TABLE IF NOT EXISTS safety_logs (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  log_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  message    TEXT NOT NULL,
  level      TEXT NOT NULL CHECK (level IN ('WARN','URGENT','BLOCK')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_safety_logs_user_date ON safety_logs(user_id, log_date DESC);
