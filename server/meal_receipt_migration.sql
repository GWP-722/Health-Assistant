-- ============================================================
-- 外卖订单解析功能 - Supabase 数据库迁移
-- ============================================================
-- 在 Supabase SQL Editor 中执行以下语句

-- 1. 扩展 diet_logs 表的 source 字段，增加 'receipt' 类型
ALTER TABLE diet_logs
  DROP CONSTRAINT IF EXISTS diet_logs_source_check;

ALTER TABLE diet_logs
  ADD CONSTRAINT diet_logs_source_check
  CHECK (source IN ('manual', 'chat', 'receipt'));

-- 2. 创建索引（提升按来源查询的效率）
CREATE INDEX IF NOT EXISTS idx_diet_logs_source
  ON diet_logs(source);

-- 验证
SELECT '✅ 迁移完成' AS status;
