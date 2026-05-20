import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const historyClient = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

export async function getHistory(token, options = {}) {
  const params = {};
  if (options.limit) params.limit = options.limit;
  if (options.before) params.before = options.before;
  if (options.sessionId) params.sessionId = options.sessionId;

  const response = await historyClient.get('/history', {
    headers: { 'Authorization': `Bearer ${token}` },
    params,
  });
  return response.data.data;
}

export async function deleteMessage(token, messageId) {
  const response = await historyClient.delete(`/history/${messageId}`, {
    headers: { 'Authorization': `Bearer ${token}` },
  });
  return response.data.data;
}

export async function clearHistory(token, sessionId) {
  const params = {};
  if (sessionId) params.sessionId = sessionId;
  const response = await historyClient.delete('/history', {
    headers: { 'Authorization': `Bearer ${token}` },
    params,
  });
  return response.data.data;
}
