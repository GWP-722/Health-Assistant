import { recognizeDish } from '../services/baiduFoodService.js';

export async function baiduRecognize(req, res) {
  try {
    const { image } = req.body;

    if (!image) {
      return res.status(400).json({ success: false, message: '请提供图片数据' });
    }

    const result = await recognizeDish(image);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('[imageRecognition] 识别失败:', error.message);
    res.status(500).json({
      success: false,
      message: error.message || '图片识别失败，请稍后重试',
    });
  }
}