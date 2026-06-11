import axios from 'axios';
import config from '../config/index.js';
import { intentRecognizer, saveChatHistory } from '../utils/intentRecognizer.js';
import MemoryManager from '../utils/memoryManager.js';
import { extractRelevantMemories, detectMemoryUpdates } from '../utils/memoryExtractor.js';
import { create as createSession, findById as findSession, update as updateSession } from '../models/Session.js';
import { createOne as createDietLog, getByUserAndDateRange } from '../models/DietLog.js';
import { estimateNutrition } from '../utils/nutritionEstimator.js';
import { findById as findUser } from '../models/User.js';
import { getPreferences } from '../models/Memory.js';

/** 本地日期格式化（避免 toISOString() 的 UTC 偏移导致日期错位） */
function fmtLocalDate(d) {
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export async function handleChatStream(req, res) {
  try {
    const { message, sessionId } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: '请输入问题' });
    }

    const userMessage = message.trim();
    const userId = req.user?.userId || null;

    // RAG 代码层安全检查
    let security = null;
    let userProfile = {};
    try {
      security = (await import('../../rag/ragSecurityCheck.js'));
    } catch (e) { /* RAG未加载 */ }

    if (security && userId) {
      userProfile = await security.buildUserProfileForSecurity(userId);
      const securityResult = security.securityCheck(userMessage, userProfile);
      if (!securityResult.safe && securityResult.level === 'danger') {
        const blockMessage = security.formatSecurityResult(securityResult);
        return res.json({
          success: true,
          reply: blockMessage,
          sessionId: sessionId || null,
          intent: { intent: '安全拦截', subIntent: 'safety_block', matchMethod: 'rag_security', safetyLevel: 'danger' },
          ragInfo: { riskLevel: 'danger', sources: [], safetyBlocked: true,
            securityBlocks: securityResult.blocks, securityWarnings: securityResult.warnings },
        });
      }
    }

    let memoryContext = '';
    let memoryManager = null;
    let supabaseContext = '';

    if (userId) {
      try {
        memoryManager = new MemoryManager(userId);
        await memoryManager.ensureInit();
        memoryContext = await memoryManager.loadContextSummary();
      } catch (err) {
        console.error('⚠️ 加载记忆失败，继续无记忆模式:', err.message);
      }

      try {
        const user = await findUser(userId);
        const prefs = await getPreferences(userId);
        const extPrefs = user?._raw?.preferences || {};

        if (user || prefs) {
          const items = [];
          if (user?.nickname) items.push(`昵称: ${user.nickname}`);
          if (user?.height && user?.weight) {
            items.push(`${user.height}cm/${user.weight}kg`);
          }
          if (user?._raw?.allergies?.length > 0) items.push(`过敏: ${user._raw.allergies.join('、')}`);
          if (extPrefs.conditions?.length > 0) items.push(`健康状况: ${extPrefs.conditions.join('、')}`);
          if (prefs?.primary_goal) {
            const goalMap = { weight_loss: '减脂', muscle_gain: '增肌', balanced: '均衡饮食' };
            items.push(`目标: ${goalMap[prefs.primary_goal] || prefs.primary_goal}`);
          }
          if (items.length > 0) {
            supabaseContext = `\n【用户档案】${items.join(' | ')}`;
          }
        }
      } catch (err) {
        console.error('⚠️ 加载Supabase用户档案失败:', err.message);
      }
    }

    let actualSessionId = sessionId;
    if (userId && !actualSessionId) {
      const newSession = await createSession(userId, '新对话');
      actualSessionId = newSession._id;
    }

    const intentResult = await intentRecognizer(userMessage, userId);

    if (memoryManager && intentResult.level !== 'SAFE') {
      await memoryManager.logSafetyRecord(userMessage, intentResult.level);
    }

    if (!intentResult.shouldCallDeepSeek) {
      let reply = intentResult.reply;
      if (intentResult.safetyMessage && (intentResult.level === 'WARN' || intentResult.level === 'URGENT')) {
        reply = `${intentResult.safetyMessage}\n\n${reply}`;
      }
      if (userId && actualSessionId) {
        await saveChatHistory(userId, actualSessionId, userMessage, reply, intentResult);
        await autoRecordMemory(memoryManager, userMessage, intentResult, reply);
      }
      return res.json({
        success: true,
        reply,
        sessionId: actualSessionId,
        intent: { intent: intentResult.intent, subIntent: intentResult.subIntent,
          matchMethod: intentResult.matchMethod, safetyLevel: intentResult.level }
      });
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    res.write(`data: ${JSON.stringify({ type: 'meta', sessionId: actualSessionId,
      intent: { intent: intentResult.intent, subIntent: intentResult.subIntent } })}\n\n`);

    if (intentResult.safetyMessage && (intentResult.level === 'WARN' || intentResult.level === 'URGENT')) {
      res.write(`data: ${JSON.stringify({ type: 'token', content: intentResult.safetyMessage + '\n\n' })}\n\n`);
    }

    let extraContext = '';
    // ============================================================
    // 核心修复：所有饮食相关意图（非仅 history_query）都查 diet_logs 数据库
    // 用户问"我吃了什么/今天饮食/上周热量/帮我记录"时，都拉取真实数据拼入 Prompt
    // ============================================================
    const dietRelatedIntents = [
      'history_query', 'food_log', 'nutrition_query', 'weight_loss',
      'muscle_gain', 'balanced_diet', 'diet_plan', 'general_chat'
    ];
    const hasFoodKeywords = /(?:吃了|饮食|记录|热量|卡路里|营养|食谱|菜单|计划|昨天|前天|今天|上周|本周|最近|摄入)/.test(userMessage);

    if (userId && (dietRelatedIntents.includes(intentResult.subIntent) || hasFoodKeywords)) {
      const { startDate, endDate } = parseDateFromMessage(userMessage, intentResult.extractedData);
      try {
        const dietLogs = await getByUserAndDateRange(userId, startDate, endDate);
        extraContext = formatDietLogsForPrompt(dietLogs, startDate, endDate);
      } catch (err) {
        console.error('⚠️ 查询饮食记录失败:', err.message);
      }
    }

    const systemContent = `你是专业的AI营养师"健康饮食助手"。用中文回复，友好亲切。

【最高优先级：数据来源规则】
- 当系统提供了【用户的饮食记录】时，你必须基于这些数据库真实数据回答用户的饮食问题
- 不要依赖对话上下文记忆，因为用户可能新建了对话
- 如果数据库没有任何记录（显示"暂无饮食记录"），如实告诉用户
- 汇总时明确列出：日期、餐次、食物、热量
- 如果用户问"我今天/昨天/本周吃了什么"，只回答数据库中的记录
- 用户档案信息（身高/体重/过敏/目标）来自 profile，与饮食记录是两套独立数据

【重要规则：用户信息严格隔离】
- 每个用户的信息完全独立，绝不混淆！
- 以下是你当前对话用户的实际档案，请严格以此为准，不要编造或混淆：
${memoryContext}${supabaseContext}${extraContext}
- 注意：如果用户档案中没有过敏原和疾病信息，则说明该用户没有已知的过敏/疾病，请不要无端猜测或编造。
- 如果用户没有明确提供个人信息，可以温和询问，但不要追问已记录的信息。`;

    const requestBody = {
      model: config.deepseek.model,
      messages: [
        { role: 'system', content: systemContent },
        { role: 'user', content: userMessage }
      ],
      temperature: 0.7,
      max_tokens: 2000,
      stream: true,
    };

    let fullReply = '';

    const response = await axios.post(config.deepseek.apiUrl, requestBody, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.deepseek.apiKey}`,
      },
      timeout: 60000,
      responseType: 'stream',
    });

    response.data.on('data', (chunk) => {
      const lines = chunk.toString().split('\n').filter(line => line.startsWith('data: '));

      for (const line of lines) {
        const dataStr = line.replace('data: ', '').trim();
        if (dataStr === '[DONE]') return;

        try {
          const parsed = JSON.parse(dataStr);
          const token = parsed.choices?.[0]?.delta?.content || '';
          if (token) {
            fullReply += token;
            res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
          }
        } catch (e) {
          // skip
        }
      }
    });

    response.data.on('end', async () => {
      if (userId && actualSessionId) {
        await saveChatHistory(userId, actualSessionId, userMessage, fullReply, intentResult);
        await autoRecordMemory(memoryManager, userMessage, intentResult, fullReply);

        await autoRecordDietLog(userId, userMessage, intentResult, actualSessionId);

        const session = await findSession(actualSessionId, userId);
        if (session && session.title === '新对话') {
          const t = userMessage.substring(0, 25).replace(/\n/g, ' ');
          await updateSession(actualSessionId, userId, { title: t + (userMessage.length > 25 ? '...' : '') });
        }
      }
      res.write(`data: ${JSON.stringify({ type: 'done', ragInfo: { riskLevel: security ? security.assessReplyRiskLevel(fullReply) : 'safe', sources: [] } })}\n\n`);
      res.end();
    });

    response.data.on('error', (err) => {
      console.error('SSE流错误:', err.message);
      res.write(`data: ${JSON.stringify({ type: 'error', content: '连接中断' })}\n\n`);
      res.end();
    });

    req.on('close', () => {
      response.data.destroy();
    });

  } catch (error) {
    console.error('Stream error:', error.message);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: '服务错误' });
    } else {
      res.write(`data: ${JSON.stringify({ type: 'error', content: error.message })}\n\n`);
      res.end();
    }
  }
}

async function autoRecordMemory(mm, userMessage, intentResult, aiReply) {
  if (!mm) return;

  try {
    const intent = intentResult.intent || '基础对话';
    const subIntent = intentResult.subIntent || 'general_chat';
    const extractedData = intentResult.extractedData || {};

    const memoryUpdates = detectMemoryUpdates(userMessage, intent, subIntent, extractedData);

    if (memoryUpdates) {
      for (const update of memoryUpdates) {
        switch (update.action) {
          case 'logDiet':
            await mm.logDietRecord(update.data);
            break;
          case 'updatePreferences':
            await mm.updatePreferences(update.section, update.data);
            break;
          case 'updateIdentityAndPref':
            await handleIdentityAndPref(mm, update.data);
            break;
        }
      }
    }

    await checkGeneralPersonalInfo(mm, userMessage, intentResult);

  } catch (error) {
    console.error('⚠️ 自动记忆记录失败:', error.message);
  }
}

function isValidAllergen(word) {
  if (!word || word.length < 1) return false;
  if (word.length === 1) return false;
  if (/[什么怎哪为如何吗呢？\?的了吗]/.test(word)) return false;
  return true;
}

async function checkGeneralPersonalInfo(mm, userMessage, intentResult) {
  const allergyKeywords = ['过敏', '不能吃', '忌口', '不耐受'];
  const hasAllergyMention = allergyKeywords.some(kw => userMessage.includes(kw));

  if (hasAllergyMention) {
    let allergyList = [];

    // 方式1：正则直接提取 "对XX过敏" / "XX过敏" / "不能吃XX"
    const directMatch = userMessage.match(/对\s*([\u4e00-\u9fa5a-zA-Z]{1,6})\s*过敏/);
    const suffixMatch = userMessage.match(/([\u4e00-\u9fa5a-zA-Z]{1,6})\s*过敏/);
    const avoidMatch = userMessage.match(/不能吃\s*([\u4e00-\u9fa5a-zA-Z]{1,6})/);

    if (directMatch) allergyList.push(directMatch[1]);
    else if (suffixMatch) {
      const captured = suffixMatch[1];
      if (isValidAllergen(captured)) allergyList.push(captured);
    }
    else if (avoidMatch) allergyList.push(avoidMatch[1]);

    // 方式2：AI提取的structured data
    const extracted = intentResult.extractedData || {};
    if (extracted.allergies || extracted.foodAllergy) {
      const aiItem = extracted.allergies || extracted.foodAllergy;
      const aiList = Array.isArray(aiItem) ? aiItem : [aiItem];
      for (const item of aiList) {
        const clean = String(item).replace(/[对过敏不能吃宜忌口]/g, '').trim();
        if (clean && !allergyList.some(a => a.includes(clean) || clean.includes(a))) {
          allergyList.push(clean);
        }
      }
    }

    // 写入记忆文件和Supabase
    if (allergyList.length > 0) {
      const uniqueAllergies = [...new Set(allergyList)];
      await mm.updatePreferences('identity', { allergies: uniqueAllergies });
      await mm.updateIdentity({ allergies: uniqueAllergies });

      try {
        const supabase = (await import('../config/supabase.js')).default;
        const userId = mm.userId;
        await supabase.from('profiles').update({ allergies: uniqueAllergies }).eq('id', userId);
        console.log(`📝 [过敏记录] userId=${userId} 新增过敏: ${uniqueAllergies.join('、')}`);
      } catch (dbErr) {
        console.error('⚠️ 过敏写入Supabase失败:', dbErr.message);
      }
    }
  }

  const healthKeywords = ['糖尿病', '高血压', '高血脂', '痛风', '胃病', '肾病', '心脏病', '脂肪肝',
    '贫血', '骨质疏松', '甲状腺', '乳糖', '麸质', '痛风', '肠胃'];
  for (const kw of healthKeywords) {
    if (userMessage.includes(kw)) {
      await mm.updatePreferences('identity', { conditions: [kw] });
      await mm.updateIdentity({ conditions: [kw] });
      break;
    }
  }

  const prefKeywords = { '素食': '素食', '吃素': '素食', '不吃肉': '素食', '清淡': '清淡', '少盐': '少盐', '少油': '少油' };
  for (const [kw, val] of Object.entries(prefKeywords)) {
    if (userMessage.includes(kw)) {
      await mm.updatePreferences('dietary', { tastePreference: val });
      await mm.updateUser({ tastePreference: val });
      break;
    }
  }
}

async function handleIdentityAndPref(mm, data) {
  const identityFields = ['name', 'height', 'weight', 'age', 'birthYear'];
  const identityData = {};
  for (const f of identityFields) {
    if (data[f] !== undefined) identityData[f] = data[f];
  }
  if (Object.keys(identityData).length > 0) {
    await mm.updateIdentity(identityData);
    await mm.updatePreferences('identity', identityData);
  }

  if (data.allergies !== undefined && data.allergies !== null) {
    const list = Array.isArray(data.allergies) ? data.allergies : [data.allergies];
    await mm.updateIdentity({ allergies: list });
    await mm.updatePreferences('identity', { allergies: list });
  }

  if (data.goal !== undefined && data.goal !== null) {
    await mm.updatePreferences('health', { primaryGoal: data.goal });
  }

  if (data.dietaryRestrictions !== undefined && data.dietaryRestrictions !== null) {
    const list = Array.isArray(data.dietaryRestrictions) ? data.dietaryRestrictions : [data.dietaryRestrictions];
    await mm.updatePreferences('dietary', { dietaryRestrictions: list });
  }
}

async function autoRecordDietLog(userId, userMessage, intentResult, sessionId) {
  if (intentResult.intent !== '饮食记录' || intentResult.subIntent !== 'food_log') return;

  try {
    const nutritionList = await estimateNutrition(userMessage, intentResult.extractedData);

    if (!nutritionList || nutritionList.length === 0) return;

    const dateInfo = parseRelativeDateInline(userMessage);
    const mealDate = dateInfo.date;
    const detectedMealType = parseMealTypeInline(userMessage);

    for (const item of nutritionList) {
      const mealTypeMap = { 'breakfast': '早餐', 'lunch': '午餐', 'dinner': '晚餐', 'snack': '加餐' };
      const mealType = detectedMealType || mealTypeMap[item.mealType] || item.mealType || '加餐';

      await createDietLog({
        userId,
        mealDate,
        mealType,
        foodName: item.foodName || '',
        quantity: item.quantity || '',
        calories: Math.round(item.calories || 0),
        protein: Number(item.protein) || 0,
        carbs: Number(item.carbs) || 0,
        fat: Number(item.fat) || 0,
        notes: item.notes || `从对话自动记录（${dateInfo.label}）`,
        sessionId: sessionId || null,
        source: 'chat',
      });
    }

    console.log(`✅ 自动饮食记录: 已保存 ${nutritionList.length} 条, 日期=${mealDate}(${dateInfo.label}) (userId=${userId})`);
    if (intentResult.extractedData) {
      intentResult.extractedData._autoLogged = true;
    }
  } catch (err) {
    console.error('⚠️ 自动饮食记录失败:', err.message);
  }
}

/**
 * 从自然语言中提取明确的年月日（如"5月16日"、"2026年3月8日"、"5/16"）
 */
function extractExplicitDate(message) {
  // 1. 完整年月日：2026年5月16日、2026-05-16、2026.5.16、2026/5/16
  let match = message.match(/(\d{4})\s*[年\-\.\/]\s*(\d{1,2})\s*[月\-\.\/]\s*(\d{1,2})\s*[日号]?/);
  if (match) {
    const year = parseInt(match[1]);
    const month = parseInt(match[2]);
    const day = parseInt(match[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
        return fmtLocalDate(d);
      }
    }
  }

  // 2. 省略年份的月日：5月16日、5月16号、5.16、5/16
  match = message.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
  if (match) {
    const month = parseInt(match[1]);
    const day = parseInt(match[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const now = new Date();
      const year = now.getFullYear();
      const d = new Date(year, month - 1, day);
      if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
        return fmtLocalDate(d);
      }
    }
  }

  // 3. 简写月日（无"月"字）：5.16、5/16、5-16
  match = message.match(/(?<!\d)(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})(?!\s*[\/\-\.]\s*\d)/);
  if (match) {
    const month = parseInt(match[1]);
    const day = parseInt(match[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const now = new Date();
      const year = now.getFullYear();
      const d = new Date(year, month - 1, day);
      if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
        return fmtLocalDate(d);
      }
    }
  }

  return null;
}

/**
 * 从用户消息和 AI 提取数据中解析日期范围
 * 使用本地时间方法避免 UTC 转换带来的日期偏移
 */
function parseDateFromMessage(message, extractedData) {
  // 优先提取明确日期（如"5月16日"）
  const explicitDate = extractExplicitDate(message);
  if (explicitDate) {
    return { startDate: explicitDate, endDate: explicitDate };
  }

  const dateMap = [
    { keys: ['前天'], offset: -2 },
    { keys: ['昨天', '昨晚'], offset: -1 },
    { keys: ['今天', '今日', '今早', '今中午', '今晚'], offset: 0 },
    { keys: ['明天'], offset: 1 },
  ];

  let startDate;
  let endDate;
  const today = new Date();
  const todayStr = fmtLocalDate(today);

  if (message.includes('这周') || message.includes('本周')) {
    const day = today.getDay() || 7;
    const monday = new Date(today);
    monday.setDate(today.getDate() - day + 1);
    startDate = fmtLocalDate(monday);
    endDate = todayStr;
  } else if (message.includes('最近') || message.includes('近几天')) {
    const past = new Date(today);
    past.setDate(today.getDate() - 7);
    startDate = fmtLocalDate(past);
    endDate = todayStr;
  } else {
    let found = false;
    for (const item of dateMap) {
      for (const key of item.keys) {
        if (message.includes(key)) {
          const target = new Date(today);
          target.setDate(today.getDate() + item.offset);
          const dateStr = fmtLocalDate(target);
          startDate = dateStr;
          endDate = dateStr;
          found = true;
          break;
        }
      }
      if (found) break;
    }

    if (!found) {
      startDate = todayStr;
      endDate = todayStr;
    }
  }

  if (extractedData?.queryDate) {
    const extraDate = extractExplicitDate(String(extractedData.queryDate));
    if (extraDate) {
      startDate = extraDate;
      endDate = extraDate;
    } else {
      const extra = parseDateFromMessage(String(extractedData.queryDate), {});
      if (extra.startDate !== todayStr) {
        startDate = extra.startDate;
        endDate = extra.endDate;
      }
    }
  }

  return { startDate, endDate };
}

function formatDietLogsForPrompt(logs, startDate, endDate) {
  if (!logs || logs.length === 0) {
    return `\n\n【用户的饮食记录 — 来自 diet_logs 数据库】\n时间段 ${startDate}~${endDate} 暂无饮食记录。\n请如实告诉用户"暂时没有找到这段时间的饮食记录"，不要编造数据。\n如果用户问"我今天吃了什么"，告诉用户可以手动添加或让AI帮忙记录。\n\n`;
  }

  const grouped = {};
  for (const log of logs) {
    if (!grouped[log.mealDate]) grouped[log.mealDate] = [];
    grouped[log.mealDate].push(log);
  }

  let text = '\n\n【用户的饮食记录 — 以下是 diet_logs 数据库中的真实数据，请据此回答（新建对话不影响此数据）】\n';
  const dates = Object.keys(grouped).sort().reverse();

  let totalCal = 0;
  for (const date of dates) {
    const dayLogs = grouped[date];
    const dateLabel = new Date(date + 'T00:00:00').toLocaleDateString('zh-CN', {
      month: 'numeric', day: 'numeric', weekday: 'short',
    });
    text += `\n📅 ${date} (${dateLabel}):\n`;
    for (const log of dayLogs) {
      totalCal += log.calories;
      const macros = [];
      if (log.protein > 0) macros.push(`蛋白质${log.protein}g`);
      if (log.carbs > 0) macros.push(`碳水${log.carbs}g`);
      if (log.fat > 0) macros.push(`脂肪${log.fat}g`);
      const macroStr = macros.length > 0 ? ` (${macros.join(', ')})` : '';
      const qtyStr = log.quantity ? ` ${log.quantity}` : '';
      const srcTag = log.source === 'chat' ? ' [AI记录]' : '';
      text += `  - ${log.mealType}: ${log.foodName}${qtyStr} ${log.calories}kcal${macroStr}${srcTag}\n`;
    }
  }
  text += `\n📊 ${dates.length}天合计热量: ${totalCal}kcal\n`;
  text += '\n请基于以上真实数据回答用户的问题，不要编造或猜测。\n';

  return text;
}

/**
 * 从消息中解析相对日期（使用本地时间避免 UTC 偏移）
 */
function parseRelativeDateInline(message) {
  const today = new Date();
  const todayStr = fmtLocalDate(today);
  if (/昨天|昨晚/.test(message)) {
    const d = new Date(today);
    d.setDate(d.getDate() - 1);
    return { date: fmtLocalDate(d), label: '昨天' };
  }
  if (/前天/.test(message)) {
    const d = new Date(today);
    d.setDate(d.getDate() - 2);
    return { date: fmtLocalDate(d), label: '前天' };
  }
  return { date: todayStr, label: '今天' };
}

/**
 * 从消息中解析餐次类型
 */
function parseMealTypeInline(message) {
  if (/早餐|早饭|早上/.test(message)) return '早餐';
  if (/午餐|午饭|中午|午间/.test(message)) return '午餐';
  if (/晚餐|晚饭|晚上/.test(message)) return '晚餐';
  if (/夜宵|宵夜/.test(message)) return '夜宵';
  if (/零食|加餐|下午茶/.test(message)) return '加餐';
  return null;
}
