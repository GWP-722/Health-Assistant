import axios from 'axios';
import { getAccessToken, clearToken, cleanBase64 } from '../imageTokenService.js';

const DISH_URL = 'https://aip.baidubce.com/rest/2.0/image-classify/v2/dish';

async function recognize(base64) {
  const image = cleanBase64(base64);

  let retries = 1;
  while (retries >= 0) {
    try {
      const token = await getAccessToken();

      const response = await axios.post(
        `${DISH_URL}?access_token=${token}`,
        new URLSearchParams({ image, top_num: '3', filter_threshold: '0.3' }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 5000 }
      );

      if (response.data.error_code) {
        if (response.data.error_code === 110 || response.data.error_code === 111) {
          clearToken(); retries--; continue;
        }
        return { type: 'dish', success: false, data: null, summary: `菜品识别失败: ${response.data.error_msg}` };
      }

      const data = parse(response.data);
      return { type: 'dish', ...data };
    } catch (error) {
      retries--;
      if (retries < 0) {
        const msg = error.code === 'ECONNABORTED' ? '菜品识别超时' : '菜品识别服务异常';
        return { type: 'dish', success: false, data: null, summary: msg };
      }
    }
  }
}

function parse(raw) {
  const results = raw.result || [];

  if (results.length === 0) {
    return {
      success: true,
      data: { dishes: [], mainDish: null, rawResult: results },
      summary: '百度菜品模型未命中菜品分类，将交由AI结合通用识别分析',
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
    }));

  if (dishes.length === 0) {
    return {
      success: true,
      data: { dishes: [], mainDish: null, rawResult: results },
      summary: '百度菜品模型置信度较低，将交由AI结合通用识别分析',
    };
  }

  const main = dishes[0];
  const summary = dishes.map(d => {
    let s = `${d.name}(${d.confidence}%`;
    if (d.calories) s += `, ${d.calories}kcal`;
    s += ')';
    return s;
  }).join(' / ');

  return {
    success: true,
    data: { dishes, mainDish: main, rawResult: results },
    summary: `识别到${dishes.length}个菜品: ${summary}`,
  };
}

export default { recognize };