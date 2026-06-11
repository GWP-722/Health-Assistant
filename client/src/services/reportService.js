import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'health_diet_token';

const api = axios.create({ timeout: 30000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function fetchWeeklyReport(type = 'week', offset = 0, refresh = false) {
  const { data } = await api.get(`${API_BASE}/report/weekly`, { params: { type, offset, refresh: refresh ? '1' : undefined } });
  return data;
}

export async function fetchAiEvaluation(reportData) {
  const { data } = await api.post(`${API_BASE}/report/ai-evaluation`, { reportData });
  return data;
}

export default { fetchWeeklyReport, fetchAiEvaluation };