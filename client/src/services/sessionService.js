import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const authClient = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * 获取所有会话列表
 */
export async function getSessions(token) {
  const res = await authClient.get('/sessions', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data.data;
}

/**
 * 创建新会话
 */
export async function createSession(token, title) {
  const res = await authClient.post('/sessions', { title },
    { headers: { Authorization: `Bearer ${token}` } });
  return res.data.data;
}

/**
 * 更新会话（重命名/置顶）
 */
export async function updateSession(token, sessionId, data) {
  const res = await authClient.patch(`/sessions/${sessionId}`, data,
    { headers: { Authorization: `Bearer ${token}` } });
  return res.data.data;
}

/**
 * 删除会话
 */
export async function deleteSession(token, sessionId) {
  const res = await authClient.delete(`/sessions/${sessionId}`,
    { headers: { Authorization: `Bearer ${token}` } });
  return res.data.data;
}
