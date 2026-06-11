/**
 * 食谱生成控制器
 *
 * 流程：接收食材 + 用户目标 → 读取用户档案/偏好/忌口 →
 * RAG检索搭配与烹饪知识 → DeepSeek生成结构化食谱 → 返回JSON
 */

import config from '../config/index.js';
import supabase from '../config/supabase.js';
import { clearUserReportCache } from '../utils/reportCache.js';
import axios from 'axios';

const LOCAL_DATE_FMT = (d) => {
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

/**
 * POST /api/recipe/generate
 * 根据食材生成多款适配食谱
 */
export async function generateRecipe(req, res, next) {
  try {
    const userId = req.user.userId;
    const { ingredients, goal, preference } = req.body;

    // ─── 1. 参数校验 ─────────────────────────────────────────
    if (!ingredients || !Array.isArray(ingredients) || ingredients.length === 0) {
      return res.status(400).json({ success: false, message: '请提供至少一种食材' });
    }

    if (ingredients.length > 20) {
      return res.status(400).json({ success: false, message: '食材数量过多，请控制在20种以内' });
    }

    const validGoals = ['weight_loss', 'muscle', 'balanced'];
    const userGoal = validGoals.includes(goal) ? goal : null;

    // ─── 2. 读取用户档案与偏好 ───────────────────────────────
    const [userProfile, userPrefs] = await Promise.all([
      fetchUserProfile(userId),
      fetchUserPreferences(userId),
    ]);

    const allergies = userProfile?.allergies || [];
    const dislikedFoods = userPrefs?.disliked_foods || [];
    const dietaryRestrictions = userPrefs?.dietary_restrictions || [];
    const primaryGoal = userGoal || userPrefs?.primary_goal || 'balanced';
    const dailyTarget = Number(userPrefs?.daily_calorie_target) || 2000;
    const tastePref = userPrefs?.taste_preference || '';
    const dietStyle = userPrefs?.diet_style || '';

    // ─── 3. RAG检索营养搭配与烹饪知识 ───────────────────────
    let ragContext = '';
    try {
      const { searchKnowledge } = await import('../../rag/ragLoader.js');
      const queries = [
        ...ingredients.slice(0, 5).map(i => `${i} 营养搭配`),
        `${primaryGoal === 'weight_loss' ? '减脂' : primaryGoal === 'muscle_gain' ? '增肌' : '均衡'} 食谱搭配`,
        '健康烹饪方式',
      ];
      const results = await Promise.all(queries.map(q => searchKnowledge(q, 2)));
      const entries = results.flat();
      if (entries.length > 0) {
        ragContext = entries
          .slice(0, 8)
          .map(e => `[${e.type || 'knowledge'}] ${e.content || e.title || ''}`)
          .join('\n');
      }
    } catch (e) {
      console.warn('[recipe] RAG检索跳过:', e.message);
    }

    // ─── 4. 构建Prompt并调用DeepSeek ────────────────────────
    const prompt = buildRecipePrompt({
      ingredients,
      primaryGoal,
      dailyTarget,
      tastePref,
      dietStyle,
      allergies,
      dislikedFoods,
      dietaryRestrictions,
      preference: preference || '',
      ragContext,
    });

    const recipes = await callDeepSeekForRecipes(prompt);

    if (!recipes || recipes.length === 0) {
      return res.status(500).json({ success: false, message: 'AI食谱生成失败，请稍后重试' });
    }

    // ─── 5. 返回结果 ────────────────────────────────────────
    res.json({
      success: true,
      data: {
        recipes,
        meta: {
          ingredientCount: ingredients.length,
          goal: primaryGoal,
          dailyTarget,
          generatedAt: new Date().toISOString(),
        },
      },
    });

  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/recipe/add-to-log
 * 将选中的食谱一键添加到饮食日志
 */
export async function addRecipeToLog(req, res, next) {
  try {
    const userId = req.user.userId;
    const { recipe, mealDate, mealType } = req.body;

    if (!recipe || !recipe.name) {
      return res.status(400).json({ success: false, message: '请提供完整的食谱数据' });
    }

    const date = mealDate || LOCAL_DATE_FMT(new Date());
    const type = ['早餐', '午餐', '晚餐', '加餐'].includes(mealType) ? mealType : '午餐';

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return res.status(400).json({ success: false, message: '日期格式不正确' });
    }

    const todayStr = LOCAL_DATE_FMT(new Date());
    if (date > todayStr) {
      return res.status(400).json({ success: false, message: '不能记录未来日期' });
    }

    const calories = Math.round(Number(recipe.calories) || 0);
    const protein = Math.round((Number(recipe.nutrients?.protein) || 0) * 100) / 100;
    const carbs = Math.round((Number(recipe.nutrients?.carbs) || 0) * 100) / 100;
    const fat = Math.round((Number(recipe.nutrients?.fat) || 0) * 100) / 100;

    const { error } = await supabase.from('diet_logs').insert({
      user_id: userId,
      meal_date: date,
      meal_type: type,
      food_name: recipe.name,
      quantity: '1份',
      calories,
      protein,
      carbs,
      fat,
      notes: `[食谱] ${recipe.ingredients || ''}`,
      source: 'manual',
    });

    if (error) {
      console.error('[recipe] 插入饮食日志失败:', error.message);
      return res.status(500).json({ success: false, message: '保存失败，请重试' });
    }

    console.log(`🍳 [食谱选用] 用户=${userId} 食谱=${recipe.name} 热量=${calories}kcal`);
    clearUserReportCache(userId);

    res.json({ success: true, message: `「${recipe.name}」已添加到饮食日志` });

  } catch (error) {
    next(error);
  }
}

/**
 * 识别食材图片（复用百度图像识别）
 */
export async function recognizeIngredients(req, res, next) {
  try {
    const { image } = req.body;

    if (!image) {
      return res.status(400).json({ success: false, message: '请提供食材图片' });
    }

    // 提取Base64
    let imageBase64;
    if (image.startsWith('data:image')) {
      imageBase64 = image;
    } else if (image.startsWith('http')) {
      try {
        const imgResp = await axios.get(image, { responseType: 'arraybuffer', timeout: 15000 });
        const ct = imgResp.headers['content-type'] || 'image/jpeg';
        imageBase64 = `data:${ct};base64,${Buffer.from(imgResp.data).toString('base64')}`;
      } catch {
        return res.status(400).json({ success: false, message: '图片链接无法访问' });
      }
    } else {
      imageBase64 = `data:image/jpeg;base64,${image}`;
    }

    // 调用百度通用物体识别
    const { getAccessToken, cleanBase64 } = await import('../services/imageTokenService.js');
    const token = await getAccessToken();
    const img = cleanBase64(imageBase64);

    const response = await axios.post(
      `https://aip.baidubce.com/rest/2.0/image-classify/v2/advanced_general?access_token=${token}`,
      new URLSearchParams({ image: img, baike_num: '0' }).toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 15000 }
    );

    if (response.data.error_code) {
      return res.status(500).json({
        success: false,
        message: `识别失败: ${response.data.error_msg}`,
      });
    }

    const results = (response.data.result || [])
      .filter(r => r.score >= 0.1)
      .slice(0, 10)
      .map(r => ({
        name: r.keyword || r.root || '',
        confidence: Math.round((r.score || 0) * 100),
      }))
      .filter(r => r.name && r.confidence >= 10);

    if (results.length === 0) {
      return res.json({
        success: true,
        data: { ingredients: [], message: '未能识别到食材，请尝试更清晰的图片' },
      });
    }

    res.json({
      success: true,
      data: {
        ingredients: results.map(r => r.name),
        details: results,
        message: `识别到 ${results.length} 种食材`,
      },
    });

  } catch (error) {
    console.error('[recipe] 食材识别失败:', error.message);
    res.status(500).json({ success: false, message: '图片识别失败，请重试' });
  }
}

/* ══════════════════════════════════════════════════════════
   辅助函数
   ══════════════════════════════════════════════════════════ */

async function fetchUserProfile(userId) {
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  return data || null;
}

async function fetchUserPreferences(userId) {
  const { data } = await supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle();
  return data || null;
}

function buildRecipePrompt(ctx) {
  const goalLabel = ctx.primaryGoal === 'weight_loss' ? '减脂' : ctx.primaryGoal === 'muscle_gain' ? '增肌' : '均衡饮食';

  // 构建约束描述
  const constraints = [];
  if (ctx.allergies.length > 0) constraints.push(`过敏源：${ctx.allergies.join('、')}`);
  if (ctx.dislikedFoods.length > 0) constraints.push(`不喜欢：${ctx.dislikedFoods.join('、')}`);
  if (ctx.dietaryRestrictions.length > 0) constraints.push(`饮食限制：${ctx.dietaryRestrictions.join('、')}`);
  if (ctx.tastePref) constraints.push(`口味偏好：${ctx.tastePref}`);
  if (ctx.dietStyle) constraints.push(`饮食风格：${ctx.dietStyle}`);
  if (ctx.preference) constraints.push(`特殊要求：${ctx.preference}`);

  return `请根据以下信息生成 2-3 款健康食谱：

【现有食材】
${ctx.ingredients.map((ing, i) => `${i + 1}. ${ing}`).join('\n')}

【用户营养目标】
- 目标：${goalLabel}
- 每日热量目标：${ctx.dailyTarget} kcal
${constraints.length > 0 ? `- 饮食约束：\n  ${constraints.join('\n  ')}` : ''}

${ctx.ragContext ? `【营养知识参考】\n${ctx.ragContext}\n` : ''}

【要求】
1. 只用现有食材或建议1-2种常见补充食材（标注"建议补充"）
2. 严格遵守用户的过敏源、忌口、饮食限制，绝对不能包含禁忌食材
3. 符合${goalLabel}的营养目标，控制总热量
4. 烹饪步骤简洁实用，适合家庭操作
5. 如果食材不足以组成完整菜品，可以适当建议补充1-2种常见调料或配菜

【输出格式】
仅返回以下JSON数组，不要输出任何其他内容：
[
  {
    "name": "食谱名称",
    "ingredients": "详细用料及用量",
    "steps": "1. 第一步\\n2. 第二步\\n3. 第三步",
    "calories": 热量数值(kcal),
    "nutrients": {
      "protein": 蛋白质克数,
      "carbs": 碳水克数,
      "fat": 脂肪克数
    },
    "difficulty": "简单/中等/困难",
    "time": "约X分钟"
  }
]`;
}

async function callDeepSeekForRecipes(prompt) {
  const response = await axios.post(
    config.deepseek.apiUrl,
    {
      model: config.deepseek.model,
      messages: [
        {
          role: 'system',
          content: `你是一位资深营养师和烹饪专家。你擅长根据现有食材和用户营养目标，设计健康、美味、易于操作的食谱。

【核心原则】
- 严格遵守用户的过敏源和忌口，绝对不推荐禁忌食材
- 优先使用用户已有食材，必要时建议1-2种常见补充食材
- 控制总热量在合理范围（减脂：300-500kcal/餐，增肌：500-700kcal/餐，均衡：400-600kcal/餐）
- 烹饪步骤清晰，注明火候和时间
- 营养配比合理（减脂：高蛋白低碳水；增肌：高蛋白适中碳水；均衡：均衡配比）

【输出规则】
仅返回JSON数组，每个食谱必须包含name、ingredients、steps、calories、nutrients(含protein/carbs/fat)、difficulty、time字段。`,
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 3000,
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.deepseek.apiKey}`,
      },
      timeout: 60000,
    }
  );

  const aiText = response.data.choices[0].message.content;
  console.log('[recipe] AI生成结果:', aiText.substring(0, 200) + '...');

  const jsonMatch = aiText.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    console.error('[recipe] AI未返回有效JSON');
    return [];
  }

  const recipes = JSON.parse(jsonMatch[0]);
  if (!Array.isArray(recipes)) return [];

  return recipes.map(r => ({
    name: r.name || '未命名食谱',
    ingredients: r.ingredients || '',
    steps: r.steps || '',
    calories: Number(r.calories) || 0,
    nutrients: {
      protein: Number(r.nutrients?.protein) || 0,
      carbs: Number(r.nutrients?.carbs) || 0,
      fat: Number(r.nutrients?.fat) || 0,
    },
    difficulty: r.difficulty || '中等',
    time: r.time || '约30分钟',
  }));
}

export default { generateRecipe, addRecipeToLog, recognizeIngredients };
