/**
 * 食谱生成服务
 *
 * 提供食材食谱生成、食材图片识别、食谱添加到饮食日志的API调用
 */

import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'health_diet_token';

const api = axios.create({ timeout: 90000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * 根据食材生成食谱
 * @param {string[]} ingredients - 食材数组
 * @param {string} goal - 营养目标 weight_loss/muscle/balanced
 * @param {string} preference - 饮食偏好与特殊要求
 */
export async function generateRecipe(ingredients, goal, preference = '') {
  const { data } = await api.post(`${API_BASE}/recipe/generate`, {
    ingredients,
    goal,
    preference,
  });
  return data;
}

/**
 * 识别食材图片
 * @param {string} image - Base64编码图片
 */
export async function recognizeIngredients(image) {
  const { data } = await api.post(`${API_BASE}/recipe/recognize-ingredients`, { image });
  return data;
}

/**
 * 将食谱添加到饮食日志
 * @param {object} recipe - 食谱对象
 * @param {string} mealDate - 日期
 * @param {string} mealType - 餐次
 */
export async function addRecipeToLog(recipe, mealDate, mealType = '午餐') {
  const { data } = await api.post(`${API_BASE}/recipe/add-to-log`, {
    recipe,
    mealDate,
    mealType,
  });
  return data;
}

export default { generateRecipe, recognizeIngredients, addRecipeToLog };
