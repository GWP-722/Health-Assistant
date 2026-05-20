/**
 * 用户饮食偏好 API 服务模块
 */
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * 获取当前用户饮食偏好
 * @param {string} token - JWT Token
 * @returns {object} 偏好数据
 */
export async function getUserPreferences(token) {
  const url = `${API_BASE}/user-preferences`;

  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}` },
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '获取偏好设置失败');
  }

  return data.data;
}

/**
 * 创建或更新用户饮食偏好
 * @param {string} token - JWT Token
 * @param {object} prefsData - 偏好数据
 * @returns {object} 保存后的数据
 */
export async function saveUserPreferences(token, prefsData) {
  const url = `${API_BASE}/user-preferences`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(prefsData),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '保存偏好设置失败');
  }

  return data.data;
}