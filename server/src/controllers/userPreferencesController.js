import supabase from '../config/supabase.js';
import MemoryManager from '../utils/memoryManager.js';

const TABLE = 'user_preferences';

// 现有表中已存在的列名，暂时只写这些
const VALID_COLS = [
  'user_id', 'favorite_foods', 'disliked_foods', 'dietary_restrictions',
  'taste_preference', 'diet_style', 'staple_foods', 'protein_sources',
  'vegetables', 'primary_goal', 'target_weight', 'goal_timeline',
  'daily_calorie_target', 'macro_ratio', 'meals_per_day', 'has_breakfast',
  'common_questions',
];

/**
 * 将写入数据中不属于数据库列的字段过滤掉
 * 只保留 VALID_COLS 中的字段
 */
function filterValidCols(data) {
  const filtered = {};
  for (const [key, value] of Object.entries(data)) {
    if (VALID_COLS.includes(key) && value !== undefined) {
      filtered[key] = value;
    }
  }
  return filtered;
}

/**
 * 将 protein/carbs/fat 三个目标编码为 macro_ratio 字符串
 * 格式: "custom__p_{protein}__c_{carbs}__f_{fat}"
 * 读取时再解码，完全兼容现有系统的 macro_ratio 字段
 */
function encodeMacroTargets(protein, carbs, fat) {
  if (protein == null && carbs == null && fat == null) return undefined;
  const p = protein != null ? Math.round(Number(protein)) : 0;
  const c = carbs != null ? Math.round(Number(carbs)) : 0;
  const f = fat != null ? Math.round(Number(fat)) : 0;
  return `custom__p_${p}__c_${c}__f_${f}`;
}

/**
 * 从 macro_ratio 字符串解码三大营养素目标
 * 兼容新格式 "custom__p_120__c_250__f_60"
 * 和旧格式 "carb50_protein25_fat25"
 */
function decodeMacroTargets(macroRatio) {
  if (!macroRatio) return { proteinTarget: null, carbsTarget: null, fatTarget: null };
  const match = macroRatio.match(/^custom__p_(\d+(?:\.\d+)?)__c_(\d+(?:\.\d+)?)__f_(\d+(?:\.\d+)?)$/);
  if (match) {
    return {
      proteinTarget: Number(match[1]) || null,
      carbsTarget: Number(match[2]) || null,
      fatTarget: Number(match[3]) || null,
    };
  }
  return { proteinTarget: null, carbsTarget: null, fatTarget: null };
}

/**
 * 获取当前用户的饮食偏好
 * GET /api/user-preferences
 */
export async function getUserPreferences(req, res, next) {
  try {
    const userId = req.user.userId;

    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    if (!data) {
      return res.json({
        success: true,
        data: {
          dietType: '',
          allergies: [],
          favoriteFoods: [],
          dislikedFoods: [],
          dietStyle: '',
          dailyCalories: 2000,
          goalType: '',
          proteinTarget: null,
          carbsTarget: null,
          fatTarget: null,
        },
      });
    }

    const GOAL_MAP_TO_FRONTEND = {
      weight_loss: 'weight_loss',
      muscle_gain: 'muscle_gain',
      balanced: 'balanced',
    };
    const macroTargets = decodeMacroTargets(data.macro_ratio);

    res.json({
      success: true,
      data: {
        dietType: data.diet_style || '',
        allergies: data.dietary_restrictions || [],
        favoriteFoods: data.favorite_foods || [],
        dislikedFoods: data.disliked_foods || [],
        dietStyle: data.diet_style || '',
        dailyCalories: data.daily_calorie_target || 2000,
        goalType: GOAL_MAP_TO_FRONTEND[data.primary_goal] || '',
        proteinTarget: macroTargets.proteinTarget,
        carbsTarget: macroTargets.carbsTarget,
        fatTarget: macroTargets.fatTarget,
      },
    });

  } catch (error) {
    next(error);
  }
}

/**
 * 创建或更新用户饮食偏好
 * POST /api/user-preferences
 *
 * 仅写入 user_preferences 表中已存在的列：
 * - dietType/dietStyle → diet_style
 * - allergies → dietary_restrictions
 * - favoriteFoods → favorite_foods
 * - dislikedFoods → disliked_foods
 * - dailyCalories → daily_calorie_target
 * - goalType → primary_goal
 * - protein/carbs/fat targets → macro_ratio（编码存储）
 */
export async function saveUserPreferences(req, res, next) {
  try {
    const userId = req.user.userId;
    const {
      dietType, allergies, favoriteFoods, dislikedFoods,
      dietStyle, dailyCalories, goalType,
      proteinTarget, carbsTarget, fatTarget,
    } = req.body;

    // 数值校验
    if (dailyCalories !== undefined && dailyCalories !== null) {
      const cal = Number(dailyCalories);
      if (isNaN(cal) || cal < 500 || cal > 10000) {
        return res.status(400).json({ success: false, message: '每日热量目标需在500-10000kcal之间' });
      }
    }

    if (proteinTarget !== undefined && proteinTarget !== null) {
      const p = Number(proteinTarget);
      if (isNaN(p) || p < 0 || p > 500) {
        return res.status(400).json({ success: false, message: '蛋白质目标需在0-500g之间' });
      }
    }

    if (carbsTarget !== undefined && carbsTarget !== null) {
      const c = Number(carbsTarget);
      if (isNaN(c) || c < 0 || c > 1000) {
        return res.status(400).json({ success: false, message: '碳水目标需在0-1000g之间' });
      }
    }

    if (fatTarget !== undefined && fatTarget !== null) {
      const f = Number(fatTarget);
      if (isNaN(f) || f < 0 || f > 300) {
        return res.status(400).json({ success: false, message: '脂肪目标需在0-300g之间' });
      }
    }

    // 构建写入数据 — 只映射到表中已存在的列
    const rawData = { user_id: userId };

    const effectiveDietStyle = dietStyle || dietType;
    if (effectiveDietStyle !== undefined) {
      rawData.diet_style = effectiveDietStyle || '';
    }

    if (allergies !== undefined) {
      rawData.dietary_restrictions = Array.isArray(allergies) ? allergies : [];
    }
    if (favoriteFoods !== undefined) {
      rawData.favorite_foods = Array.isArray(favoriteFoods) ? favoriteFoods : [];
    }
    if (dislikedFoods !== undefined) {
      rawData.disliked_foods = Array.isArray(dislikedFoods) ? dislikedFoods : [];
    }
    if (dailyCalories !== undefined && dailyCalories !== null) {
      rawData.daily_calorie_target = Math.round(Number(dailyCalories));
    }
    if (goalType !== undefined) {
      rawData.primary_goal = goalType || '';
    }

    // 编码营养素目标到 macro_ratio
    if (proteinTarget !== undefined || carbsTarget !== undefined || fatTarget !== undefined) {
      const encoded = encodeMacroTargets(proteinTarget, carbsTarget, fatTarget);
      if (encoded) {
        rawData.macro_ratio = encoded;
      }
    }

    const upsertData = filterValidCols(rawData);

    if (Object.keys(upsertData).length <= 1) {
      return res.status(400).json({ success: false, message: '没有需要保存的数据' });
    }

    // 先检查是否已有记录
    const { data: existing } = await supabase
      .from(TABLE)
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    let result;
    if (existing) {
      const { data: updated, error } = await supabase
        .from(TABLE)
        .update(upsertData)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (error) throw error;
      result = updated;
    } else {
      const { data: inserted, error } = await supabase
        .from(TABLE)
        .insert(upsertData)
        .select('*')
        .single();
      if (error) throw error;
      result = inserted;
    }

    // 与记忆系统同步
    try {
      const mm = new MemoryManager(userId);
      await mm.initialize();

      const userData = {};
      if (effectiveDietStyle !== undefined) userData.dietStyle = effectiveDietStyle;
      if (favoriteFoods !== undefined) userData.favoriteFoods = favoriteFoods;
      if (dislikedFoods !== undefined) userData.dislikedFoods = dislikedFoods;
      if (allergies !== undefined) userData.allergies = allergies;

      if (Object.keys(userData).length > 0) {
        await mm.updateUser(userData);
        await mm.updatePreferences('dietary', {
          ...userData,
          dietaryRestrictions: allergies || [],
        });
      }

      const healthData = {};
      if (dailyCalories !== undefined && dailyCalories !== null) healthData.dailyCalorieTarget = Math.round(Number(dailyCalories));
      if (goalType !== undefined) healthData.primaryGoal = goalType;
      if (proteinTarget !== undefined && proteinTarget !== null) healthData.proteinTarget = Number(proteinTarget);
      if (carbsTarget !== undefined && carbsTarget !== null) healthData.carbsTarget = Number(carbsTarget);
      if (fatTarget !== undefined && fatTarget !== null) healthData.fatTarget = Number(fatTarget);

      if (Object.keys(healthData).length > 0) {
        await mm.updatePreferences('health', healthData);
      }
    } catch (memErr) {
      console.error(`⚠️ 记忆同步失败 (${userId}):`, memErr.message);
    }

    // 读取回完整数据以便返回
    const macroTargets = decodeMacroTargets(result.macro_ratio);

    res.json({
      success: true,
      message: '偏好设置已保存',
      data: {
        dietType: result.diet_style || '',
        allergies: result.dietary_restrictions || [],
        favoriteFoods: result.favorite_foods || [],
        dislikedFoods: result.disliked_foods || [],
        dietStyle: result.diet_style || '',
        dailyCalories: result.daily_calorie_target || 2000,
        goalType: result.primary_goal || '',
        proteinTarget: macroTargets.proteinTarget,
        carbsTarget: macroTargets.carbsTarget,
        fatTarget: macroTargets.fatTarget,
      },
    });

  } catch (error) {
    next(error);
  }
}