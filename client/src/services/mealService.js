/**
 * 外卖订单解析服务
 *
 * 提供订单截图解析与批量保存接口
 */

import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'health_diet_token';

const api = axios.create({ timeout: 60000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * 解析外卖订单截图
 * @param {string} image - Base64编码图片或图片URL
 * @returns {{ success: boolean, data: { dishes, totalCalories, confidence } }}
 */
export async function parseReceipt(image) {
  const { data } = await api.post(`${API_BASE}/meal/parse-receipt`, { image });
  return data;
}

/**
 * 批量保存菜品到饮食日志
 * @param {object[]} dishes - 解析后的菜品数组
 * @param {string} mealDate - 就餐日期 YYYY-MM-DD
 * @param {string} mealType - 餐次类型 早餐/午餐/晚餐/加餐
 */
export async function saveDishes(dishes, mealDate, mealType = '午餐') {
  const { data } = await api.post(`${API_BASE}/meal/save-dishes`, {
    dishes,
    mealDate,
    mealType,
  });
  return data;
}

export default { parseReceipt, saveDishes };
