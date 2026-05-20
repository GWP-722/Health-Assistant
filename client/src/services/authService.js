import axios from 'axios';

/**
 * 用户认证 API 服务模块
 * 负责注册、登录、获取用户信息等认证相关请求
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const authClient = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * 用户注册
 * @param {string} username - 用户名
 * @param {string} email - 邮箱
 * @param {string} password - 密码
 * @returns {object} { token, user }
 */
export async function register(username, email, password) {
  const response = await authClient.post('/auth/register', {
    username, email, password,
  });
  return response.data.data;
}

/**
 * 用户登录（支持用户名或邮箱登录）
 * @param {string} username - 用户名或邮箱
 * @param {string} password - 密码
 * @returns {object} { token, user }
 */
export async function login(username, password) {
  const response = await authClient.post('/auth/login', {
    username, password,
  });
  return response.data.data;
}

/**
 * 获取当前登录用户信息
 * @param {string} token - JWT Token
 * @returns {object} 用户信息
 */
export async function getCurrentUser(token) {
  const response = await authClient.get('/auth/me', {
    headers: { 'Authorization': `Bearer ${token}` },
  });
  return response.data.data;
}
