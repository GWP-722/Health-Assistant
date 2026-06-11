/**
 * 营养报告缓存工具
 *
 * 以「用户ID + 统计周期 + 起止日期」为键缓存周报数据与AI评估结果
 * 避免重复调用 DeepSeek LLM，减少 Token 消耗，提升加载速度
 *
 * 缓存有效期：60 分钟
 * 触发重新生成：用户增/改/删饮食记录时清空对应缓存，或手动点击刷新按钮
 */

const TTL_MS = 60 * 60 * 1000;

const store = new Map();

function makeKey(userId, type, startDate, endDate) {
  return `report:${userId}:${type}:${startDate}:${endDate}`;
}

function makeAiKey(userId, type, startDate, endDate) {
  return `ai:${userId}:${type}:${startDate}:${endDate}`;
}

function now() {
  return Date.now();
}

export function getReportCache(userId, type, startDate, endDate) {
  const key = makeKey(userId, type, startDate, endDate);
  const entry = store.get(key);
  if (!entry) return null;
  if (now() - entry.timestamp > TTL_MS) {
    store.delete(key);
    return null;
  }
  return entry.data;
}

export function setReportCache(userId, type, startDate, endDate, data) {
  const key = makeKey(userId, type, startDate, endDate);
  store.set(key, { data, timestamp: now() });
}

export function getAiCache(userId, type, startDate, endDate) {
  const key = makeAiKey(userId, type, startDate, endDate);
  const entry = store.get(key);
  if (!entry) return null;
  if (now() - entry.timestamp > TTL_MS) {
    store.delete(key);
    return null;
  }
  return entry.data;
}

export function setAiCache(userId, type, startDate, endDate, data) {
  const key = makeAiKey(userId, type, startDate, endDate);
  store.set(key, { data, timestamp: now() });
}

/**
 * 清空指定用户的所有报告缓存
 * 在饮食记录增/改/删后调用，确保下次访问重新生成最新数据
 */
export function clearUserReportCache(userId) {
  const prefix = `report:${userId}:`;
  const aiPrefix = `ai:${userId}:`;
  for (const key of store.keys()) {
    if (key.startsWith(prefix) || key.startsWith(aiPrefix)) {
      store.delete(key);
    }
  }
}

/**
 * 获取缓存统计信息（调试用）
 */
export function getCacheStats() {
  return {
    size: store.size,
    entries: Array.from(store.entries()).map(([k, v]) => ({
      key: k,
      age: Math.round((now() - v.timestamp) / 1000) + 's',
    })),
  };
}

export default { getReportCache, setReportCache, getAiCache, setAiCache, clearUserReportCache, getCacheStats };
