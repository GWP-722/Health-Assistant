import { getDeepSeekReply } from '../services/deepseekService.js';
import { intentRecognizer, saveChatHistory } from '../utils/intentRecognizer.js';
import MemoryManager from '../utils/memoryManager.js';
import { detectMemoryUpdates } from '../utils/memoryExtractor.js';
import { create as createSession, findById as findSession } from '../models/Session.js';
import { findById } from '../models/User.js';
import supabase from '../config/supabase.js';

let ragEngine = null;
async function getRagEngine() {
  if (!ragEngine) {
    try {
      const mod = await import('../../rag/ragEngine.js');
      ragEngine = mod.processRagQuery;
    } catch (e) {
      ragEngine = null;
    }
  }
  return ragEngine;
}

let ragSecurity = null;
async function getRagSecurity() {
  if (!ragSecurity) {
    try {
      ragSecurity = await import('../../rag/ragSecurityCheck.js');
    } catch (e) {
      ragSecurity = null;
    }
  }
  return ragSecurity;
}

let ragLoaderMod = null;
async function getRagLoader() {
  if (!ragLoaderMod) {
    try {
      ragLoaderMod = await import('../../rag/ragLoader.js');
    } catch (e) {
      ragLoaderMod = null;
    }
  }
  return ragLoaderMod;
}

export async function handleChat(req, res, next) {
  try {
    const { message, sessionId } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: '请输入你的饮食问题'
      });
    }

    const userMessage = message.trim();
    const userId = req.user?.userId || null;

    let actualSessionId = sessionId;
    if (userId && !actualSessionId) {
      const newSession = await createSession(userId, '新对话');
      actualSessionId = newSession._id;
    }

    const security = await getRagSecurity();
    const userProfile = userId ? await security.buildUserProfileForSecurity(userId) : {};

    if (security) {
      const securityResult = security.securityCheck(userMessage, userProfile);

      if (!securityResult.safe && securityResult.level === 'danger') {
        const blockMessage = security.formatSecurityResult(securityResult);
        return res.json({
          success: true,
          reply: blockMessage,
          sessionId: actualSessionId,
          intent: {
            intent: '安全拦截',
            subIntent: 'safety_block',
            matchMethod: 'rag_security',
            safetyLevel: 'danger',
          },
          ragInfo: {
            riskLevel: 'danger',
            sources: [],
            safetyBlocked: true,
            securityBlocks: securityResult.blocks,
            securityWarnings: securityResult.warnings,
          },
        });
      }
    }

    const intentResult = await intentRecognizer(userMessage, userId);

    let reply;
    let ragInfo = null;

    if (intentResult.shouldCallDeepSeek) {
      if (intentResult.subIntent === 'general_chat' || intentResult.subIntent === 'nutrition_query' ||
          intentResult.subIntent === 'weight_loss' || intentResult.subIntent === 'muscle_gain' ||
          intentResult.subIntent === 'balanced_diet' || intentResult.subIntent === 'history_query' ||
          intentResult.subIntent === 'diet_plan') {

        const engine = await getRagEngine();
        const loader = await getRagLoader();
        if (engine && loader && loader.isInitialized()) {
          try {
            const ragResult = await engine(userMessage, userProfile);
            if (!ragResult.blocked) {
              reply = ragResult.answer;
              ragInfo = {
                riskLevel: ragResult.riskLevel,
                sources: ragResult.sources || [],
                ragSources: ragResult.ragSources || null,
                safetyBlocked: false,
                securityWarnings: ragResult.securityResult?.warnings || [],
              };

              if (security && securityResult) {
                if (securityResult.warnings.length > 0) {
                  const warnText = '\n\n' + securityResult.warnings.map(w => w.message).join('\n');
                  reply = reply + warnText;
                }
              }
            }
          } catch (ragErr) {
            console.warn('⚠️ RAG增强回答失败，回退到标准模式:', ragErr.message);
          }
        }
      }

      if (!reply) {
        reply = await getDeepSeekReply(userMessage, intentResult, userId);

        const llmRisk = security ? security.assessReplyRiskLevel(reply) : 'safe';
        ragInfo = {
          riskLevel: llmRisk,
          sources: [],
          ragSources: null,
          safetyBlocked: false,
        };
      }
    } else {
      reply = intentResult.reply;
      ragInfo = {
        riskLevel: intentResult.level === 'BLOCK' ? 'danger' : intentResult.level === 'WARN' ? 'warning' : 'safe',
        sources: [],
        ragSources: null,
        safetyBlocked: intentResult.level === 'BLOCK',
      };
    }

    if (intentResult.safetyMessage && (intentResult.level === 'WARN' || intentResult.level === 'URGENT')) {
      reply = `${intentResult.safetyMessage}\n\n${reply}`;
    }

    if (userId && actualSessionId) {
      await saveChatHistory(userId, actualSessionId, userMessage, reply, intentResult);
      await autoRecordMemory(userId, userMessage, intentResult, actualSessionId);

      const session = await findSession(actualSessionId, userId);
      if (session && session.title === '新对话') {
        const { update } = await import('../models/Session.js');
        const autoTitle = userMessage.substring(0, 25).replace(/\n/g, ' ');
        await update(actualSessionId, userId, { title: autoTitle + (userMessage.length > 25 ? '...' : '') });
      }
    }

    res.json({
      success: true,
      reply,
      sessionId: actualSessionId,
      intent: {
        intent: intentResult.intent,
        subIntent: intentResult.subIntent,
        matchMethod: intentResult.matchMethod,
        safetyLevel: intentResult.level,
      },
      ragInfo: ragInfo || {
        riskLevel: 'safe',
        sources: [],
        ragSources: null,
      },
    });

  } catch (error) {
    next(error);
  }
}

async function autoRecordMemory(userId, userMessage, intentResult, actualSessionId) {
  try {
    const mm = new MemoryManager(userId);
    await mm.ensureInit();

    const intent = intentResult.intent || '基础对话';
    const subIntent = intentResult.subIntent || 'general_chat';
    const extractedData = intentResult.extractedData || {};

    const memoryUpdates = detectMemoryUpdates(userMessage, intent, subIntent, extractedData);

    if (memoryUpdates) {
      for (const update of memoryUpdates) {
        switch (update.action) {
          case 'logDiet':
            await mm.logDietRecord(update.data);
            // 将饮食记录写入 Supabase diet_logs 表，确保前端列表可见
            await saveDietLogToSupabase(userId, update.data, actualSessionId);
            break;
          case 'updatePreferences':
            await mm.updatePreferences(update.section, update.data);
            break;
          case 'updateIdentityAndPref':
            await mm.updateIdentity(update.data);
            await mm.updatePreferences(update.section, update.data);
            break;
        }
      }

      // 关键！将聊天中提取的信息同步到数据库（profiles + user_preferences 表）
      await syncChatUpdatesToDb(userId, memoryUpdates);
    }

    if (intentResult.level !== 'SAFE') {
      await mm.logSafetyRecord(userMessage, intentResult.level);
    }
  } catch (error) {
    console.error('⚠️ 自动记忆记录失败:', error.message);
  }
}

/**
 * 将聊天中提取的用户信息同步到数据库
 *
 * 解决之前"只有记忆文件更新、数据库未更新"的问题
 * 从聊天中提取的 name/height/weight/allergies/goal 等字段 -> 写入 profiles + user_preferences 表
 */
async function syncChatUpdatesToDb(userId, updates) {
  const profileFields = {};
  const extPrefs = {};
  const prefsFields = {};

  for (const update of updates) {
    if (update.action !== 'updateIdentityAndPref' && update.action !== 'updatePreferences') continue;

    const data = update.data;

    // ─── profiles 表字段 ───
    if (data.height !== undefined) profileFields.height = Math.round(Number(data.height) * 10) / 10;
    if (data.weight !== undefined) profileFields.weight = Math.round(Number(data.weight) * 10) / 10;
    if (data.nickname !== undefined) profileFields.nickname = String(data.nickname).trim().substring(0, 30);
    if (data.gender !== undefined) {
      const g = data.gender;
      if (g === '男' || g === 'male') profileFields.gender = 'male';
      else if (g === '女' || g === 'female') profileFields.gender = 'female';
      else profileFields.gender = g;
    }
    if (data.age !== undefined) profileFields.age = Math.round(Number(data.age));
    if (data.allergies !== undefined) {
      const allergyArr = Array.isArray(data.allergies) ? data.allergies : [String(data.allergies)];
      // 合并现有过敏源
      profileFields.allergies = allergyArr;
    }

    // ─── profiles.preferences JSONB 扩展字段 ───
    if (data.name !== undefined) extPrefs.name = String(data.name).trim().substring(0, 50);
    if (data.birthYear !== undefined) extPrefs.birthYear = Number(data.birthYear);
    if (data.conditions !== undefined) extPrefs.conditions = Array.isArray(data.conditions) ? data.conditions : [];

    // ─── user_preferences 表字段 ───
    if (data.primaryGoal !== undefined) prefsFields.primary_goal = data.primaryGoal;
    if (data.dietaryRestrictions !== undefined) {
      prefsFields.dietary_restrictions = Array.isArray(data.dietaryRestrictions) ? data.dietaryRestrictions : [String(data.dietaryRestrictions)];
    }
  }

  // ─── 写入 profiles 表 ───
  const dbFields = {};
  if (Object.keys(profileFields).length > 0) Object.assign(dbFields, profileFields);

  if (Object.keys(extPrefs).length > 0) {
    // 读取现有 preferences JSONB 并合并
    try {
      const user = await findById(userId);
      let currentExtPrefs = {};
      try {
        if (user?._raw?.preferences && typeof user._raw.preferences === 'object') {
          currentExtPrefs = user._raw.preferences;
        }
      } catch { /* ignore */ }
      const merged = { ...currentExtPrefs, ...extPrefs };
      dbFields.preferences = merged;
    } catch { /* ignore */ }
  }

  if (Object.keys(dbFields).length > 0) {
    try {
      const dbPayload = {};
      if (dbFields.nickname !== undefined) dbPayload.nickname = dbFields.nickname;
      if (dbFields.gender !== undefined) dbPayload.gender = dbFields.gender;
      if (dbFields.age !== undefined) dbPayload.age = dbFields.age;
      if (dbFields.height !== undefined) dbPayload.height = dbFields.height;
      if (dbFields.weight !== undefined) dbPayload.weight = dbFields.weight;
      if (dbFields.allergies !== undefined) dbPayload.allergies = dbFields.allergies;
      if (dbFields.preferences !== undefined) dbPayload.preferences = dbFields.preferences;

      if (Object.keys(dbPayload).length > 0) {
        await supabase
          .from('profiles')
          .update(dbPayload)
          .eq('id', userId);
      }
    } catch (err) {
      console.error('⚠️ 同步 profiles 表失败:', err.message);
    }
  }

  // ─── 写入 user_preferences 表 ───
  if (Object.keys(prefsFields).length > 0) {
    try {
      const prefPayload = { user_id: userId, ...prefsFields };

      const { data: existing } = await supabase
        .from('user_preferences')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();

      if (existing) {
        await supabase
          .from('user_preferences')
          .update(prefPayload)
          .eq('user_id', userId);
      } else {
        await supabase
          .from('user_preferences')
          .insert(prefPayload);
      }
      } catch (err) {
      console.error('⚠️ 同步 user_preferences 表失败:', err.message);
    }
  }
}

/**
 * 将对话中提取的饮食记录写入 Supabase diet_logs 表
 * 同时记录解析链路日志便于排查日期识别问题
 */
async function saveDietLogToSupabase(userId, dietData, sessionId) {
  try {
    const mealDate = dietData.mealDate;
    const mealType = dietData.mealType;
    const foodName = dietData.food;
    const calories = Math.round(Number(dietData.calories) || 0);

    if (!mealDate || !foodName) return;

    const { data, error } = await supabase
      .from('diet_logs')
      .insert({
        user_id: userId,
        session_id: sessionId || null,
        meal_date: mealDate,
        meal_type: mealType,
        food_name: foodName,
        calories,
        protein: 0,
        carbs: 0,
        fat: 0,
        notes: `来自对话（${dietData.mealDateLabel || '今天'}）`,
      })
      .select('*')
      .single();

    if (error) {
      console.error('⚠️ [饮食记录写入] Supabase 写入失败:', error.message);
      return;
    }

    console.log(`📝 [饮食记录写入] 日期=${mealDate}(${dietData.mealDateLabel || '-'}) 餐次=${mealType} 食物=${foodName} 热量=${calories}kcal`);
  } catch (err) {
    console.error('⚠️ [饮食记录写入] 异常:', err.message);
  }
}