import dishRecognizer from './recognizers/dishRecognizer.js';

const RECOGNITION_TIMEOUT_MS = 7000;

function withTimeout(promise, ms, fallback) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function recognize(imageBase64) {
  if (!imageBase64) {
    return { success: false, type: 'none', summary: '未提供图片数据', data: null };
  }

  const timeoutFallback = {
    success: false,
    type: 'timeout',
    summary: '图片识别超时，请换一张清晰的小图重试',
    data: null,
  };

  const dishResult = await withTimeout(
    dishRecognizer.recognize(imageBase64),
    RECOGNITION_TIMEOUT_MS,
    timeoutFallback,
  );

  if (dishResult.type === 'timeout') {
    return dishResult;
  }

  if (dishResult.success && dishResult.data?.mainDish?.confidence >= 20) {
    return dishResult;
  }

  if (dishResult.success && dishResult.data?.mainDish?.confidence >= 10) {
    return { ...dishResult, summary: (dishResult.summary || '') + ' [低置信度，将交由AI结合知识库辅助分析]' };
  }

  if (dishResult.success) {
    return { ...dishResult, summary: (dishResult.summary || '') + ' [菜品模型无法精确分类食材，将交由AI+营养知识库分析]' };
  }

  return {
    success: true,
    type: 'dish',
    data: { dishes: [], mainDish: null, rawResult: [] },
    summary: '菜品识别未能返回结果，将转交AI结合视觉特征与营养知识库进行分析',
  };
}

export { recognize };