/**
 * 百度智能云 OCR 文字识别服务
 *
 * 用于外卖订单截图的文字提取，为后续结构化解析提供原始文本
 * 使用通用文字识别（高精度版）接口：accurate_basic
 */

import axios from 'axios';
import { getAccessToken, clearToken, cleanBase64 } from './imageTokenService.js';

const OCR_URL = 'https://aip.baidubce.com/rest/2.0/ocr/v1/accurate_basic';

/**
 * 对订单截图进行 OCR 文字识别
 * @param {string} imageBase64 - 图片的 Base64 编码（可含 data:image 前缀）
 * @returns {{ success: boolean, text: string, words: string[], wordsResult: object[] }}
 */
export async function recognizeReceiptText(imageBase64) {
  const image = cleanBase64(imageBase64);

  if (!image) {
    throw new Error('图片数据为空，请重新上传');
  }

  let retries = 2;
  let lastError = null;

  while (retries >= 0) {
    try {
      const token = await getAccessToken();

      const response = await axios.post(
        `${OCR_URL}?access_token=${token}`,
        new URLSearchParams({
          image,
          language_type: 'CHN_ENG',
          detect_direction: 'true',
          paragraph: 'true',
          probability: 'true',
        }).toString(),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 30000,
        }
      );

      const data = response.data;

      // token 过期/无效，刷新后重试
      if (data.error_code === 110 || data.error_code === 111) {
        clearToken();
        retries--;
        continue;
      }

      if (data.error_code) {
        throw new Error(`百度OCR错误(${data.error_code}): ${data.error_msg}`);
      }

      const wordsResult = data.words_result || [];
      const words = wordsResult.map(w => w.words || '').filter(Boolean);
      const text = words.join('\n');

      return {
        success: true,
        text,
        words,
        wordsResult: wordsResult.map(w => ({
          text: w.words || '',
          probability: w.probability ? Math.round(w.probability.average * 100) : null,
        })),
      };

    } catch (error) {
      lastError = error;
      if (retries > 0) {
        retries--;
        continue;
      }
      break;
    }
  }

  throw lastError || new Error('百度OCR识别失败，请稍后重试');
}

export default { recognizeReceiptText };
