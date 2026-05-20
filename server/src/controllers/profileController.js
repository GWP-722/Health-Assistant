import { findById, updateUser } from '../models/User.js';
import { getPreferences } from '../models/Memory.js';
import MemoryManager from '../utils/memoryManager.js';
import supabase from '../config/supabase.js';

/**
 * 获取当前用户的完整档案 + 偏好（对齐 IDENTITY.md + USER.md 所有字段）
 * GET /api/profile
 */
export async function getProfile(req, res, next) {
  try {
    const userId = req.user.userId;

    const user = await findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    // 解析 profiles.preferences JSONB 中的扩展字段
    let extPrefs = {};
    try {
      if (user._raw?.preferences && typeof user._raw.preferences === 'object') {
        extPrefs = user._raw.preferences;
      }
    } catch { /* ignore */ }

    // 计算 BMI
    let bmi = null;
    if (user.height && user.weight) {
      const h = Number(user.height) / 100;
      bmi = Math.round((Number(user.weight) / (h * h)) * 10) / 10;
    }

    // 获取 user_preferences 中的饮食偏好
    let preferences = null;
    try {
      const prefs = await getPreferences(userId);
      if (prefs) {
        // 解码 macro_ratio 中的营养素目标
        const macroTargets = decodeMacroTargets(prefs.macro_ratio || prefs.macroRatio);

        preferences = {
          favoriteFoods: prefs.favorite_foods || [],
          dislikedFoods: prefs.disliked_foods || [],
          dietaryRestrictions: prefs.dietary_restrictions || [],
          tastePreference: prefs.taste_preference || '',
          dietStyle: prefs.diet_style || '',
          stapleFoods: prefs.staple_foods || [],
          proteinSources: prefs.protein_sources || [],
          vegetables: prefs.vegetables || [],
          primaryGoal: prefs.primary_goal || '',
          targetWeight: prefs.target_weight || null,
          goalTimeline: prefs.goal_timeline || '',
          dailyCalorieTarget: prefs.daily_calorie_target || 2000,
          macroRatio: prefs.macro_ratio || '',
          proteinTarget: macroTargets.proteinTarget,
          carbsTarget: macroTargets.carbsTarget,
          fatTarget: macroTargets.fatTarget,
          mealsPerDay: prefs.meals_per_day ?? 3,
          hasBreakfast: prefs.has_breakfast !== false,
          commonQuestions: prefs.common_questions || [],
        };
      }
    } catch { /* 偏好加载失败不阻塞 */ }

    // 身份档案字段（对齐 IDENTITY.md）
    const profile = {
      id: user._id,
      username: user.username,
      email: user.email,
      name: extPrefs.name || '',
      nickname: user.nickname || '',
      gender: user.gender || '',
      birthYear: extPrefs.birthYear || null,
      age: user.age || null,
      height: user.height || null,
      weight: user.weight || null,
      bmi,
      conditions: extPrefs.conditions || [],
      allergies: user._raw?.allergies || [],
      medications: extPrefs.medications || [],
      notes: extPrefs.notes || '',
      createdAt: user.createdAt,
    };

    res.json({
      success: true,
      data: { profile, preferences },
    });

  } catch (error) {
    next(error);
  }
}

/**
 * 更新当前用户档案 + 偏好
 * PUT /api/profile
 *
 * 同时更新：
 * - profiles 表（基础身份信息）
 * - profiles.preferences JSONB（扩展字段：name, birthYear, conditions, medications, notes）
 * - user_preferences 表（饮食偏好与目标）
 * - IDENTITY.md（记忆系统）
 * - USER.md（记忆系统）
 */
export async function updateProfile(req, res, next) {
  try {
    const userId = req.user.userId;
    const { profile: profileFields, preferences: prefsFields } = req.body;

    // ─── 处理身份档案字段 ───
    const identityUpdates = {};
    const extPrefUpdates = {};

    const p = profileFields || {};
    const q = prefsFields || {};

    if (p.nickname !== undefined) {
      if (typeof p.nickname !== 'string' || p.nickname.trim().length > 30) {
        return res.status(400).json({ success: false, message: '昵称长度为1-30个字符' });
      }
      identityUpdates.nickname = p.nickname.trim();
    }

    if (p.gender !== undefined) {
      if (!['male', 'female', 'other', ''].includes(p.gender)) {
        return res.status(400).json({ success: false, message: '性别取值无效' });
      }
      identityUpdates.gender = p.gender;
    }

    // 年龄 / 出生年份 互转
    if (p.birthYear !== undefined && p.birthYear !== null && p.birthYear !== '') {
      const by = Number(p.birthYear);
      if (isNaN(by) || by < 1900 || by > new Date().getFullYear()) {
        return res.status(400).json({ success: false, message: '出生年份需在1900-当前年份之间' });
      }
      extPrefUpdates.birthYear = by;
      // 根据出生年份计算年龄
      identityUpdates.age = new Date().getFullYear() - by;
    } else if (p.age !== undefined) {
      const ageNum = Number(p.age);
      if (isNaN(ageNum) || ageNum < 1 || ageNum > 150) {
        return res.status(400).json({ success: false, message: '年龄需在1-150之间' });
      }
      identityUpdates.age = Math.round(ageNum);
      // 根据年龄估算出生年份
      extPrefUpdates.birthYear = new Date().getFullYear() - Math.round(ageNum);
    }

    if (p.height !== undefined) {
      const h = Number(p.height);
      if (isNaN(h) || h < 50 || h > 250) {
        return res.status(400).json({ success: false, message: '身高需在50-250cm之间' });
      }
      identityUpdates.height = Math.round(h * 10) / 10;
    }

    if (p.weight !== undefined) {
      const w = Number(p.weight);
      if (isNaN(w) || w < 20 || w > 300) {
        return res.status(400).json({ success: false, message: '体重需在20-300kg之间' });
      }
      identityUpdates.weight = Math.round(w * 10) / 10;
    }

    // profiles 表扩展字段（存 JSONB）
    if (p.name !== undefined) extPrefUpdates.name = String(p.name).trim().substring(0, 50);
    if (p.conditions !== undefined) extPrefUpdates.conditions = Array.isArray(p.conditions) ? p.conditions : [];
    if (p.medications !== undefined) extPrefUpdates.medications = Array.isArray(p.medications) ? p.medications : [];
    if (p.notes !== undefined) extPrefUpdates.notes = String(p.notes || '').substring(0, 500);

    // profiles.allergies（TEXT[] 字段）
    const allergiesVal = p.allergies !== undefined ? (Array.isArray(p.allergies) ? p.allergies : []) : undefined;

    // 写入 profiles 表
    let updatedUser;
    if (Object.keys(identityUpdates).length > 0 || allergiesVal !== undefined || Object.keys(extPrefUpdates).length > 0) {
      // 读取现有 preferences JSONB 并合并
      const currentUser = await findById(userId);
      let currentExtPrefs = {};
      try {
        if (currentUser._raw?.preferences && typeof currentUser._raw.preferences === 'object') {
          currentExtPrefs = currentUser._raw.preferences;
        }
      } catch { /* ignore */ }

      const mergedExtPrefs = { ...currentExtPrefs, ...extPrefUpdates };

      const updatePayload = { ...identityUpdates };
      if (allergiesVal !== undefined) {
        updatePayload.allergies = allergiesVal;
      }
      if (Object.keys(mergedExtPrefs).length > 0) {
        updatePayload.preferences = mergedExtPrefs;
      }

      updatedUser = await updateUserRaw(userId, updatePayload);
    } else {
      updatedUser = await findById(userId);
    }

    // ─── 处理饮食偏好字段（写入 user_preferences 表）───
    if (q && Object.keys(q).filter(k => k !== 'proteinTarget' && k !== 'carbsTarget' && k !== 'fatTarget').length > 0 || hasMacroFields(q)) {
      await savePreferencesToDb(userId, q);
    }

    // ─── 同步记忆系统 ───
    try {
      const mm = new MemoryManager(userId);
      await mm.initialize({ username: updatedUser?.username || req.user.username });

      // 重新读取完整数据用于记忆同步
      const currentUser = await findById(userId);
      let currentExtPrefs = {};
      try {
        if (currentUser._raw?.preferences && typeof currentUser._raw.preferences === 'object') {
          currentExtPrefs = currentUser._raw.preferences;
        }
      } catch { /* ignore */ }

      const finalHeight = p.height !== undefined ? Number(p.height) : currentUser.height;
      const finalWeight = p.weight !== undefined ? Number(p.weight) : currentUser.weight;
      const bmi = (finalHeight && finalWeight)
        ? Math.round((Number(finalWeight) / ((Number(finalHeight) / 100) ** 2)) * 10) / 10
        : null;

      // 更新 IDENTITY.md
      const identityData = {};
      if (p.name !== undefined) identityData.name = p.name;
      if (p.nickname !== undefined) identityData.nickname = p.nickname;
      if (p.gender !== undefined) identityData.gender = p.gender === 'male' ? '男' : p.gender === 'female' ? '女' : '';
      if (p.birthYear !== undefined) identityData.birthYear = String(p.birthYear || '');
      if (p.height !== undefined) identityData.height = String(p.height);
      if (p.weight !== undefined) identityData.weight = String(p.weight);
      identityData.bmi = bmi ? String(bmi) : '';
      if (p.conditions !== undefined) identityData.conditions = p.conditions;
      if (p.allergies !== undefined) identityData.allergies = p.allergies;
      if (p.medications !== undefined) identityData.medications = p.medications;
      if (p.notes !== undefined) identityData.notes = p.notes;

      if (Object.keys(identityData).length > 0) {
        await mm.updateIdentity(identityData);
        await mm.updatePreferences('identity', {
          name: identityData.name,
          gender: identityData.gender,
          birthYear: identityData.birthYear ? Number(identityData.birthYear) : null,
          height: identityData.height ? Number(identityData.height) : null,
          weight: identityData.weight ? Number(identityData.weight) : null,
          bmi: bmi,
          conditions: p.conditions !== undefined ? p.conditions : currentExtPrefs.conditions || [],
          allergies: p.allergies !== undefined ? p.allergies : currentUser._raw?.allergies || [],
          medications: p.medications !== undefined ? p.medications : currentExtPrefs.medications || [],
        });
      }

      // 更新 USER.md
      if (q && Object.keys(q).length > 0) {
        await syncUserMemory(mm, userId, q);
      }
    } catch (memErr) {
      console.error(`⚠️ 记忆同步失败 (${userId}):`, memErr.message);
    }

    // ─── 重新读取完整数据返回 ───
    const finalUser = await findById(userId);
    let finalExtPrefs = {};
    try {
      if (finalUser._raw?.preferences && typeof finalUser._raw.preferences === 'object') {
        finalExtPrefs = finalUser._raw.preferences;
      }
    } catch { /* ignore */ }

    const finalBmi = (finalUser.height && finalUser.weight)
      ? Math.round((Number(finalUser.weight) / ((Number(finalUser.height) / 100) ** 2)) * 10) / 10
      : null;

    let finalPrefs = null;
    try {
      const dbPrefs = await getPreferences(userId);
      if (dbPrefs) {
        const mt = decodeMacroTargets(dbPrefs.macro_ratio || dbPrefs.macroRatio);
        finalPrefs = {
          favoriteFoods: dbPrefs.favorite_foods || [],
          dislikedFoods: dbPrefs.disliked_foods || [],
          dietaryRestrictions: dbPrefs.dietary_restrictions || [],
          tastePreference: dbPrefs.taste_preference || '',
          dietStyle: dbPrefs.diet_style || '',
          stapleFoods: dbPrefs.staple_foods || [],
          proteinSources: dbPrefs.protein_sources || [],
          vegetables: dbPrefs.vegetables || [],
          primaryGoal: dbPrefs.primary_goal || '',
          targetWeight: dbPrefs.target_weight || null,
          goalTimeline: dbPrefs.goal_timeline || '',
          dailyCalorieTarget: dbPrefs.daily_calorie_target || 2000,
          macroRatio: dbPrefs.macro_ratio || '',
          proteinTarget: mt.proteinTarget,
          carbsTarget: mt.carbsTarget,
          fatTarget: mt.fatTarget,
          mealsPerDay: dbPrefs.meals_per_day ?? 3,
          hasBreakfast: dbPrefs.has_breakfast !== false,
          commonQuestions: dbPrefs.common_questions || [],
        };
      }
    } catch { /* ignore */ }

    res.json({
      success: true,
      message: '档案与偏好已保存',
      data: {
        profile: {
          id: finalUser._id,
          username: finalUser.username,
          email: finalUser.email,
          name: finalExtPrefs.name || '',
          nickname: finalUser.nickname || '',
          gender: finalUser.gender || '',
          birthYear: finalExtPrefs.birthYear || null,
          age: finalUser.age || null,
          height: finalUser.height || null,
          weight: finalUser.weight || null,
          bmi: finalBmi,
          conditions: finalExtPrefs.conditions || [],
          allergies: finalUser._raw?.allergies || [],
          medications: finalExtPrefs.medications || [],
          notes: finalExtPrefs.notes || '',
          createdAt: finalUser.createdAt,
        },
        preferences: finalPrefs,
      },
    });

  } catch (error) {
    next(error);
  }
}

// ─── 工具函数 ───

/**
 * 解码 macro_ratio 中的营养素目标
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

function encodeMacroTargets(protein, carbs, fat) {
  if (protein == null && carbs == null && fat == null) return undefined;
  const p = protein != null ? Math.round(Number(protein)) : 0;
  const c = carbs != null ? Math.round(Number(carbs)) : 0;
  const f = fat != null ? Math.round(Number(fat)) : 0;
  return `custom__p_${p}__c_${c}__f_${f}`;
}

function hasMacroFields(q) {
  return (q.proteinTarget !== undefined || q.carbsTarget !== undefined || q.fatTarget !== undefined);
}

/**
 * 直接更新 profiles 表（绕过 User model 的字段过滤）
 */
async function updateUserRaw(userId, fields) {
  const dbFields = {};

  if (fields.nickname !== undefined) dbFields.nickname = fields.nickname;
  if (fields.gender !== undefined) dbFields.gender = fields.gender;
  if (fields.age !== undefined) dbFields.age = fields.age;
  if (fields.height !== undefined) dbFields.height = fields.height;
  if (fields.weight !== undefined) dbFields.weight = fields.weight;
  if (fields.allergies !== undefined) dbFields.allergies = fields.allergies;
  if (fields.preferences !== undefined) dbFields.preferences = fields.preferences;

  if (Object.keys(dbFields).length === 0) return findById(userId);

  const { data, error } = await supabase
    .from('profiles')
    .update(dbFields)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;

  return {
    _id: data.id, id: data.id,
    username: data.username, email: data.email,
    nickname: data.nickname || '',
    gender: data.gender || '',
    age: data.age, height: data.height, weight: data.weight,
    _raw: data,
    createdAt: data.created_at,
  };
}

/**
 * 写入 user_preferences 表
 */
async function savePreferencesToDb(userId, q) {
  const TABLE = 'user_preferences';

  const validCols = [
    'user_id', 'favorite_foods', 'disliked_foods', 'dietary_restrictions',
    'taste_preference', 'diet_style', 'staple_foods', 'protein_sources',
    'vegetables', 'primary_goal', 'target_weight', 'goal_timeline',
    'daily_calorie_target', 'macro_ratio', 'meals_per_day', 'has_breakfast',
    'common_questions',
  ];

  const rawData = { user_id: userId };

  if (q.favoriteFoods !== undefined) rawData.favorite_foods = Array.isArray(q.favoriteFoods) ? q.favoriteFoods : [];
  if (q.dislikedFoods !== undefined) rawData.disliked_foods = Array.isArray(q.dislikedFoods) ? q.dislikedFoods : [];
  if (q.dietaryRestrictions !== undefined) rawData.dietary_restrictions = Array.isArray(q.dietaryRestrictions) ? q.dietaryRestrictions : [];
  if (q.tastePreference !== undefined) rawData.taste_preference = q.tastePreference || '';
  if (q.dietStyle !== undefined) rawData.diet_style = q.dietStyle || '';
  if (q.stapleFoods !== undefined) rawData.staple_foods = Array.isArray(q.stapleFoods) ? q.stapleFoods : [];
  if (q.proteinSources !== undefined) rawData.protein_sources = Array.isArray(q.proteinSources) ? q.proteinSources : [];
  if (q.vegetables !== undefined) rawData.vegetables = Array.isArray(q.vegetables) ? q.vegetables : [];
  if (q.primaryGoal !== undefined) rawData.primary_goal = q.primaryGoal || '';
  if (q.targetWeight !== undefined) rawData.target_weight = q.targetWeight ? Number(q.targetWeight) : null;
  if (q.goalTimeline !== undefined) rawData.goal_timeline = q.goalTimeline || '';
  if (q.dailyCalorieTarget !== undefined) rawData.daily_calorie_target = Math.round(Number(q.dailyCalorieTarget)) || 2000;
  if (q.mealsPerDay !== undefined) rawData.meals_per_day = Math.max(1, Math.min(8, Math.round(Number(q.mealsPerDay) || 3)));
  if (q.hasBreakfast !== undefined) rawData.has_breakfast = Boolean(q.hasBreakfast);
  if (q.commonQuestions !== undefined) rawData.common_questions = Array.isArray(q.commonQuestions) ? q.commonQuestions : [];

  // 营养素目标编码到 macro_ratio
  if (q.proteinTarget !== undefined || q.carbsTarget !== undefined || q.fatTarget !== undefined) {
    rawData.macro_ratio = encodeMacroTargets(q.proteinTarget, q.carbsTarget, q.fatTarget);
  } else if (q.macroRatio !== undefined) {
    rawData.macro_ratio = q.macroRatio;
  }

  // 过滤只保留有效列
  const filtered = {};
  for (const [key, value] of Object.entries(rawData)) {
    if (validCols.includes(key) && value !== undefined) {
      filtered[key] = value;
    }
  }

  if (Object.keys(filtered).length <= 1) return;

  const { data: existing } = await supabase
    .from(TABLE)
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing) {
    await supabase.from(TABLE).update(filtered).eq('user_id', userId);
  } else {
    await supabase.from(TABLE).insert(filtered);
  }
}

/**
 * 同步 USER.md 和 preferences.json（饮食部分）
 */
async function syncUserMemory(mm, userId, q) {
  // 更新 USER.md
  const userData = {};
  if (q.favoriteFoods !== undefined) userData.favoriteFoods = q.favoriteFoods;
  if (q.dislikedFoods !== undefined) userData.dislikedFoods = q.dislikedFoods;
  if (q.dietaryRestrictions !== undefined) userData.dietaryRestrictions = q.dietaryRestrictions;
  if (q.tastePreference !== undefined) userData.tastePreference = q.tastePreference;
  if (q.dietStyle !== undefined) userData.dietStyle = q.dietStyle;
  if (q.stapleFoods !== undefined) userData.stapleFoods = q.stapleFoods;
  if (q.proteinSources !== undefined) userData.proteinSources = q.proteinSources;
  if (q.vegetables !== undefined) userData.vegetables = q.vegetables;
  if (q.primaryGoal !== undefined) userData.primaryGoal = goalLabel(q.primaryGoal);
  if (q.targetWeight !== undefined) userData.targetWeight = q.targetWeight ? String(q.targetWeight) : '';
  if (q.goalTimeline !== undefined) userData.goalTimeline = q.goalTimeline;
  if (q.dailyCalorieTarget !== undefined) userData.dailyCalorieTarget = String(q.dailyCalorieTarget);
  if (q.mealsPerDay !== undefined) userData.mealsPerDay = String(q.mealsPerDay);
  if (q.hasBreakfast !== undefined) userData.hasBreakfast = q.hasBreakfast ? '是' : '否';
  if (q.commonQuestions !== undefined) userData.commonQuestions = q.commonQuestions;

  const macroFields = {};
  if (q.proteinTarget !== undefined || q.carbsTarget !== undefined || q.fatTarget !== undefined) {
    userData.macroRatio = encodeMacroTargets(q.proteinTarget, q.carbsTarget, q.fatTarget) || '';
  }

  if (Object.keys(userData).length > 0) {
    await mm.updateUser(userData);
  }

  // 更新 preferences.json
  const dietaryData = {};
  if (q.favoriteFoods !== undefined) dietaryData.favoriteFoods = q.favoriteFoods;
  if (q.dislikedFoods !== undefined) dietaryData.dislikedFoods = q.dislikedFoods;
  if (q.dietaryRestrictions !== undefined) dietaryData.dietaryRestrictions = q.dietaryRestrictions;
  if (q.tastePreference !== undefined) dietaryData.tastePreference = q.tastePreference;
  if (q.dietStyle !== undefined) dietaryData.dietStyle = q.dietStyle;
  if (q.stapleFoods !== undefined) dietaryData.stapleFoods = q.stapleFoods;
  if (q.proteinSources !== undefined) dietaryData.proteinSources = q.proteinSources;
  if (q.vegetables !== undefined) dietaryData.vegetables = q.vegetables;

  const healthData = {};
  if (q.primaryGoal !== undefined) healthData.primaryGoal = q.primaryGoal;
  if (q.targetWeight !== undefined) healthData.targetWeight = q.targetWeight ? Number(q.targetWeight) : null;
  if (q.goalTimeline !== undefined) healthData.goalTimeline = q.goalTimeline;
  if (q.dailyCalorieTarget !== undefined) healthData.dailyCalorieTarget = Math.round(Number(q.dailyCalorieTarget)) || 2000;
  if (q.mealsPerDay !== undefined) healthData.mealsPerDay = Math.round(Number(q.mealsPerDay)) || 3;
  if (q.hasBreakfast !== undefined) healthData.hasBreakfast = Boolean(q.hasBreakfast);
  if (q.proteinTarget !== undefined || q.carbsTarget !== undefined || q.fatTarget !== undefined) {
    healthData.macroRatio = encodeMacroTargets(q.proteinTarget, q.carbsTarget, q.fatTarget) || healthData.macroRatio;
  }

  if (Object.keys(dietaryData).length > 0) {
    await mm.updatePreferences('dietary', dietaryData);
  }
  if (Object.keys(healthData).length > 0) {
    await mm.updatePreferences('health', healthData);
  }
}

function goalLabel(val) {
  const map = { weight_loss: '减脂', muscle_gain: '增肌', balanced: '均衡饮食', maintain: '维持' };
  return map[val] || val || '未设置';
}