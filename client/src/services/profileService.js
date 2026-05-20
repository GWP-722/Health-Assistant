/**
 * 用户档案 API 服务模块
 * 负责个人信息的获取与更新（对齐 IDENTITY.md + USER.md 所有字段）
 */
const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * 获取当前用户完整档案信息（身份 + 偏好）
 * @param {string} token - JWT Token
 * @returns {object} { profile, preferences }
 */
export async function getProfile(token) {
  const url = `${API_BASE}/profile`;

  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}` },
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '获取用户信息失败');
  }

  return data.data;
}

/**
 * 更新用户档案 + 偏好（一次性保存所有字段）
 * @param {string} token - JWT Token
 * @param {object} profileData - 档案字段（对齐 IDENTITY.md）
 * @param {object} preferencesData - 偏好字段（对齐 USER.md）
 * @returns {object} { profile, preferences }
 */
export async function updateProfile(token, profileData, preferencesData) {
  const url = `${API_BASE}/profile`;

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({
      profile: profileData,
      preferences: preferencesData,
    }),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '保存失败');
  }

  return data.data;
}