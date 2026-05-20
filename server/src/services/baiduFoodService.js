import axios from 'axios';
import { getAccessToken, cleanBase64 } from './imageTokenService.js';

const DISH_RECOGNIZE_URL = 'https://aip.baidubce.com/rest/2.0/image-classify/v2/dish';

async function recognizeDish(imageBase64) {
  const image = cleanBase64(imageBase64);

  let retries = 2;
  let lastError = null;

  while (retries >= 0) {
    try {
      const token = await getAccessToken();

      const response = await axios.post(
        `${DISH_RECOGNIZE_URL}?access_token=${token}`,
        new URLSearchParams({
          image,
          top_num: '3',
          filter_threshold: '0.3',
        }).toString(),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 30000,
        }
      );

      if (response.data.error_code) {
        if (response.data.error_code === 110 || response.data.error_code === 111) {
          const { clearToken } = await import('./imageTokenService.js');
          clearToken();
          retries--;
          continue;
        }
        throw new Error(`百度API错误(${response.data.error_code}): ${response.data.error_msg}`);
      }

      const result = parseBaiduResult(response.data);
      return result;
    } catch (error) {
      lastError = error;
      if (retries > 0) {
        retries--;
        continue;
      }
    }
  }

  throw lastError || new Error('百度菜品识别失败');
}

function parseBaiduResult(data) {
  const results = data.result || [];

  if (results.length === 0) {
    return {
      success: true,
      dishes: [],
      mainDish: null,
      message: '未识别到菜品，将交由AI分析食材',
      engine: 'baidu',
      needAiFallback: true,
    };
  }

  const dishes = results
    .filter(item => (item.probability || 0) >= 0.15)
    .map(item => ({
      name: item.name || '未知菜品',
      confidence: item.probability ? Math.round(item.probability * 100) : 0,
      calories: item.calorie ? Math.round(Number(item.calorie)) : null,
      protein: item.protein ? Math.round(Number(item.protein) * 100) / 100 : null,
      carbs: item.carbohydrate ? Math.round(Number(item.carbohydrate) * 100) / 100 : null,
      fat: item.fat ? Math.round(Number(item.fat) * 100) / 100 : null,
      rawCalorie: item.calorie,
    }));

  if (dishes.length === 0) {
    return {
      success: true,
      dishes: [],
      mainDish: null,
      message: '菜品识别置信度不足，将交由AI分析',
      engine: 'baidu',
      needAiFallback: true,
    };
  }

  const mainDish = dishes[0];

  return {
    success: true,
    dishes,
    mainDish,
    message: `识别到 ${dishes.length} 个菜品`,
    engine: 'baidu',
  };
}

export { recognizeDish, getAccessToken };