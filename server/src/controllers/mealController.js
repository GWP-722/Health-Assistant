/**
 * 外卖订单解析控制器
 *
 * 流程：接收订单截图 → 百度OCR提取文字 → DeepSeek结构化解析菜品 → RAG营养校准 → 返回结果
 * 保存：前端确认后调用 saveDishes 批量写入 diet_logs 表
 */

import config from '../config/index.js';
import supabase from '../config/supabase.js';
import { recognizeReceiptText } from '../services/baiduOcrService.js';
import { clearUserReportCache } from '../utils/reportCache.js';
import axios from 'axios';

// RAG 模块缓存（避免每次调用都动态 import）
let ragSearchKnowledge = null;
let ragModuleLoaded = false;
let ragModuleError = null;

// 单次加载 RAG 模块（启动时或首次使用时）
async function loadRagModule() {
  if (ragModuleLoaded) return;
  ragModuleLoaded = true;
  try {
    const ragModule = await import('../../rag/ragLoader.js');
    ragSearchKnowledge = ragModule.searchKnowledge;
    console.log('[meal] RAG 模块加载成功');
  } catch (e) {
    ragModuleError = e;
    console.warn('[meal] RAG 模块加载失败，营养校准将跳过知识库检索:', e.message);
  }
}

const LOCAL_DATE_FMT = (d) => {
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

/**
 * POST /api/meal/parse-receipt
 * 解析外卖订单截图，返回结构化菜品列表及预估营养数据
 */
export async function parseReceipt(req, res, next) {
  try {
    const { image } = req.body;

    if (!image) {
      return res.status(400).json({ success: false, message: '请提供订单截图（Base64或图片URL）' });
    }

    // ─── 1. 判断图片格式并提取Base64 ──────────────────────────────────
    let imageBase64;
    if (image.startsWith('data:image')) {
      imageBase64 = image;
    } else if (image.startsWith('http://') || image.startsWith('https://')) {
      // 下载远程图片
      try {
        const imgResp = await axios.get(image, {
          responseType: 'arraybuffer',
          timeout: 15000,
        });
        const contentType = imgResp.headers['content-type'] || 'image/jpeg';
        const b64 = Buffer.from(imgResp.data).toString('base64');
        imageBase64 = `data:${contentType};base64,${b64}`;
      } catch (e) {
        return res.status(400).json({ success: false, message: '图片URL无法访问，请检查链接或直接上传图片' });
      }
    } else {
      imageBase64 = `data:image/jpeg;base64,${image}`;
    }

    // ─── 2. 百度OCR 提取订单文字 ─────────────────────────────────────
    let ocrResult;
    try {
      ocrResult = await recognizeReceiptText(imageBase64);
    } catch (ocrError) {
      console.error('[meal] OCR失败:', ocrError.message);
      return res.status(500).json({
        success: false,
        message: '图片文字识别失败，请确认图片清晰、包含订单文字信息',
        error: ocrError.message,
      });
    }

    if (!ocrResult.text || ocrResult.text.trim().length < 5) {
      return res.status(422).json({
        success: false,
        message: '未能从图片中识别到有效的订单文字，请确认是美团/饿了么的订单截图',
      });
    }

    // ─── 3. DeepSeek 结构化解析菜品 ───────────────────────────────────
    const parsedDishes = await parseDishesWithDeepSeek(ocrResult.text);

    if (!parsedDishes || parsedDishes.length === 0) {
      return res.status(422).json({
        success: false,
        message: '未能从订单文字中解析出菜品信息，请确认图片包含完整订单内容',
      });
    }

    // ─── 4. RAG 营养知识库校准 ───────────────────────────────────────
    const calibratedDishes = await calibrateWithRAG(parsedDishes);

    // ─── 5. 计算统计信息 ─────────────────────────────────────────────
    const totalCalories = calibratedDishes.reduce((sum, d) => sum + (Number(d.calories) || 0), 0);
    const avgConfidence = calibratedDishes.length > 0
      ? Math.round(calibratedDishes.reduce((sum, d) => sum + (d.confidence || 70), 0) / calibratedDishes.length)
      : 0;

    res.json({
      success: true,
      data: {
        dishes: calibratedDishes,
        totalCalories: Math.round(totalCalories),
        confidence: avgConfidence,
        ocrText: ocrResult.text,
      },
    });

  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/meal/save-dishes
 * 批量保存解析后的菜品到 diet_logs 表
 */
export async function saveDishes(req, res, next) {
  try {
    const userId = req.user.userId;
    const { dishes, mealDate, mealType } = req.body;

    if (!dishes || !Array.isArray(dishes) || dishes.length === 0) {
      return res.status(400).json({ success: false, message: '请提供至少一条菜品数据' });
    }

    const validTypes = ['早餐', '午餐', '晚餐', '加餐'];
    const date = mealDate || LOCAL_DATE_FMT(new Date());
    const type = validTypes.includes(mealType) ? mealType : '午餐';

    // 校验日期
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return res.status(400).json({ success: false, message: '日期格式不正确' });
    }

    const todayStr = LOCAL_DATE_FMT(new Date());
    if (date > todayStr) {
      return res.status(400).json({ success: false, message: '不能记录未来日期' });
    }

    // 构建批量插入数据
    const rows = dishes.map((dish) => ({
      user_id: userId,
      meal_date: date,
      meal_type: type,
      food_name: dish.name || '未知菜品',
      quantity: dish.quantity || '1份',
      calories: Math.round(Number(dish.calories) || 0),
      protein: Math.round((Number(dish.protein) || 0) * 100) / 100,
      carbs: Math.round((Number(dish.carbs) || 0) * 100) / 100,
      fat: Math.round((Number(dish.fat) || 0) * 100) / 100,
      notes: dish.price ? `¥${dish.price}` : '',
      source: 'manual',
    }));

    // 批量插入 Supabase
    let savedCount = 0;
    try {
      const { data, error } = await supabase
        .from('diet_logs')
        .insert(rows)
        .select('id');

      if (!error && data) {
        savedCount = data.length;
      } else if (error) {
        // 逐条插入兜底
        for (const row of rows) {
          try {
            const { error: singleErr } = await supabase.from('diet_logs').insert(row);
            if (!singleErr) savedCount++;
          } catch (e) {
            console.error('[meal] 单条插入失败:', e.message);
          }
        }
      }
    } catch (dbError) {
      console.error('[meal] 批量插入失败:', dbError.message);
      // 逐条兜底
      for (const row of rows) {
        try {
          const { error: singleErr } = await supabase.from('diet_logs').insert(row);
          if (!singleErr) savedCount++;
        } catch (e) {
          console.error('[meal] 单条插入失败:', e.message);
        }
      }
    }

    console.log(`📝 [外卖解析] 用户=${userId} 日期=${date} 餐次=${type} 保存=${savedCount}/${dishes.length}条`);

    // 清除营养报告缓存
    clearUserReportCache(userId);

    res.json({
      success: true,
      message: `成功保存 ${savedCount} 条饮食记录`,
      data: { savedCount, total: dishes.length },
    });

  } catch (error) {
    next(error);
  }
}

/**
 * 使用 DeepSeek LLM 将 OCR 提取的订单文字解析为结构化菜品列表
 */
async function parseDishesWithDeepSeek(ocrText) {
  const prompt = buildParsePrompt(ocrText);

  try {
    const response = await axios.post(
      config.deepseek.apiUrl,
      {
        model: config.deepseek.model,
        messages: [
          {
            role: 'system',
            content: `你是一个专业的外卖订单解析助手。你的任务是将OCR识别的外卖订单文本解析为结构化的菜品列表。

【解析规则】
1. 识别菜品名称：去掉套餐前缀、规格说明、口味备注，保留核心菜品名
2. 提取数量：如"x2"、"2份"、"2件"等，默认为1
3. 提取价格：找到每道菜对应的金额，格式为数字（如29.9、¥36）
4. 预估热量：根据菜品名称和分量，给出合理的热量估算值(kcal)
5. 过滤无关内容：忽略店铺名称、地址、电话、订单号、配送信息等非菜品内容

【输出格式】
仅返回以下JSON数组，不要输出任何其他内容：
[
  {
    "name": "菜品名称",
    "quantity": "1份",
    "price": "价格",
    "calories": 预估热量数值
  }
]

注意：
- price字段只保留数字（去掉¥符号）
- 如果价格无法确定，price填"未知"
- calories必须是数字，不能是字符串`,
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 2000,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.deepseek.apiKey}`,
        },
        timeout: 30000,
      }
    );

    const aiText = response.data.choices[0].message.content;
    console.log('[meal] DeepSeek解析结果:', aiText.substring(0, 200) + '...');

    // 从AI回复中提取JSON
    const jsonMatch = aiText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.error('[meal] AI未返回有效JSON');
      return [];
    }

    const dishes = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(dishes)) return [];

    // 补充默认字段
    return dishes.map((d, i) => ({
      name: d.name || `菜品${i + 1}`,
      quantity: d.quantity || '1份',
      price: d.price || '',
      calories: Number(d.calories) || 0,
      confidence: 80,
    }));

  } catch (error) {
    console.error('[meal] DeepSeek解析失败:', error.message);
    throw new Error('AI菜品解析失败，请稍后重试');
  }
}

/**
 * 通过RAG营养知识库 + DeepSeek 校准菜品的完整营养成分
 */
async function calibrateWithRAG(dishes) {
  if (!dishes || dishes.length === 0) return [];

  // 确保 RAG 模块已加载（仅首次会尝试 import）
  await loadRagModule();

  // 获取RAG知识库中相关营养知识
  let ragContext = '';
  if (ragSearchKnowledge) {
    try {
      const dishNames = dishes.map(d => d.name).filter(Boolean);
      const searchResults = await Promise.all(
        dishNames.map(name => ragSearchKnowledge(name, 2))
      );
      const allEntries = searchResults.flat();
      if (allEntries.length > 0) {
        ragContext = allEntries
          .map(e => `[${e.type || 'knowledge'}] ${e.id}: ${e.content || e.title}`)
          .join('\n');
      }
    } catch (e) {
      // 区分：模块加载成功但检索失败（如知识库文件损坏）
      console.warn('[meal] RAG检索运行时错误:', e.message);
    }
  } else if (ragModuleError) {
    // 模块不存在时的明确提示（仅首次打印，后续静默跳过）
    if (!ragModuleError.logged) {
      console.warn('[meal] RAG模块不可用，跳过知识库检索');
      ragModuleError.logged = true;
    }
  }

  // 构建营养估算 Prompt
  const dishList = dishes.map((d, i) =>
    `${i + 1}. ${d.name}（${d.quantity}）- 预估热量${d.calories || 0}kcal`
  ).join('\n');

  const prompt = `请为以下菜品补充完整的营养成分数据。${ragContext ? '\n\n【参考知识库】\n' + ragContext : ''}

【菜品列表】
${dishList}

请对每道菜品输出如下JSON数组：
[
  {
    "index": 编号(从1开始),
    "name": "菜品名称",
    "quantity": "份量",
    "price": "价格(有则保留)",
    "calories": 热量(kcal, 整数),
    "protein": 蛋白质(g, 两位小数),
    "carbs": 碳水化合物(g, 两位小数),
    "fat": 脂肪(g, 两位小数),
    "confidence": 置信度(0-100整数)
  }
]

注意：
- 所有数值必须是数字类型，不能是字符串
- 热量根据菜品类型和份量合理估算（小份8折，大份1.5倍）
- 优先参考知识库中的营养数据
- 仅返回JSON数组，不要输出其他内容`;

  try {
    const response = await axios.post(
      config.deepseek.apiUrl,
      {
        model: config.deepseek.model,
        messages: [
          {
            role: 'system',
            content: '你是专业的营养师，擅长根据菜品名称估算营养成分。只返回JSON，不输出其他内容。',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 2000,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.deepseek.apiKey}`,
        },
        timeout: 30000,
      }
    );

    const aiText = response.data.choices[0].message.content;

    const jsonMatch = aiText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return dishes;

    const calibrated = JSON.parse(jsonMatch[0]);

    console.log(`[meal] RAG校准完成: ${calibrated.length}道菜品`);

    return calibrated.map((d, i) => ({
      name: d.name || dishes[i]?.name || `菜品${i + 1}`,
      quantity: d.quantity || dishes[i]?.quantity || '1份',
      price: d.price || dishes[i]?.price || '',
      calories: Number(d.calories) || Number(dishes[i]?.calories) || 0,
      protein: Number(d.protein) || 0,
      carbs: Number(d.carbs) || 0,
      fat: Number(d.fat) || 0,
      confidence: d.confidence || 70,
    }));

  } catch (error) {
    console.warn('[meal] RAG校准失败，使用原始数据:', error.message);
    // 返回原始数据，补充默认营养值为0
    return dishes.map(d => ({
      name: d.name,
      quantity: d.quantity || '1份',
      price: d.price || '',
      calories: Number(d.calories) || 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      confidence: d.confidence || 50,
    }));
  }
}

/**
 * 构建 DeepSeek 解析提示词
 */
function buildParsePrompt(ocrText) {
  return `请解析以下外卖订单OCR识别文字，提取所有菜品信息：

\`\`\`
${ocrText}
\`\`\`

请识别：
1. 每道菜品的名称（去掉套餐前缀、规格备注，保留核心菜名）
2. 数量（没有标注则默认为1份）
3. 价格（找到对应的金额数字）
4. 预估热量（根据菜品名称和类型合理估算，单位kcal）

只返回JSON数组格式。`;
}

export default { parseReceipt, saveDishes };
