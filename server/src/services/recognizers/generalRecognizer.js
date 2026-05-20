import axios from 'axios';
import { getAccessToken, clearToken, cleanBase64 } from '../imageTokenService.js';

const GENERAL_URL = 'https://aip.baidubce.com/rest/2.0/image-classify/v2/advanced_general';

async function recognize(base64) {
  const image = cleanBase64(base64);

  let retries = 1;
  while (retries >= 0) {
    try {
      const token = await getAccessToken();

      const response = await axios.post(
        `${GENERAL_URL}?access_token=${token}`,
        new URLSearchParams({ image, baike_num: '0' }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 5000 }
      );

      if (response.data.error_code) {
        if (response.data.error_code === 110 || response.data.error_code === 111) {
          clearToken(); retries--; continue;
        }
        return { type: 'general', success: false, data: null, summary: `通用识别失败: ${response.data.error_msg}` };
      }

      const data = parse(response.data);
      return { type: 'general', ...data };
    } catch (error) {
      retries--;
      if (retries < 0) {
        const msg = error.code === 'ECONNABORTED' ? '通用识别超时' : '通用识别服务异常';
        return { type: 'general', success: false, data: null, summary: msg };
      }
    }
  }
}

function parse(raw) {
  const results = raw.result || [];
  if (results.length === 0) {
    return { success: false, data: null, summary: '未识别到有效内容' };
  }

  const items = results
    .filter(r => r.score >= 0.15)
    .slice(0, 8)
    .map(r => ({
      keyword: r.keyword || '',
      name: r.root || r.keyword || '',
      score: r.score ? Math.round(r.score * 100) : 0,
    }));

  if (items.length === 0) {
    return { success: false, data: null, summary: '图片内容不清晰，未识别到有效信息' };
  }

  const main = items[0];
  const tagLine = items.map(i => `${i.keyword}(${i.score}%)`).join(', ');

  return {
    success: true,
    data: {
      mainObject: main,
      objects: items,
      category: classifyType(items),
      rawResult: results,
    },
    summary: `通用识别: ${tagLine}`,
  };
}

function classifyType(items) {
  const keywords = items.map(i => i.keyword + i.name).join(' ');
  if (/餐|饭|菜|肉|鱼|面|汤|烤|炸|煮|蒸|火锅|外卖|pizza|burger|noodle|rice|food/.test(keywords)) return 'food';
  if (/店|餐厅|饭馆|美食|招牌|menu|restaurant/.test(keywords)) return 'restaurant';
  if (/药|胶囊|药片|处方|medic|drug/.test(keywords)) return 'medicine';
  if (/水果|蔬菜|苹果|香蕉/.test(keywords)) return 'food';
  return 'general';
}

export default { recognize };