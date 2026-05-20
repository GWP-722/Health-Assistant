import axios from 'axios';
import config from '../config/index.js';
import { recognize as recognizeImage } from '../services/imageRecognitionRouter.js';
import MemoryManager from '../utils/memoryManager.js';
import { detectMemoryUpdates } from '../utils/memoryExtractor.js';
import { getByUserAndDateRange } from '../models/DietLog.js';
import { findById as findUser } from '../models/User.js';
import { getPreferences } from '../models/Memory.js';
import { create as createSession } from '../models/Session.js';
import { saveChatHistory } from '../utils/intentRecognizer.js';
import { saveChatImage, encodeImageContent } from '../utils/imageStorage.js';

function sse(res, data) {
  try { res.write(`data: ${JSON.stringify(data)}\n\n`); } catch { /* ignore */ }
}

export async function handleImageChat(req, res) {
  const startTime = Date.now();

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  try {
    const { message, imageBase64, sessionId } = req.body;

    if (!imageBase64) {
      sse(res, { type: 'error', content: '请上传图片' });
      sse(res, { type: 'done', ragInfo: null });
      res.end();
      return;
    }

    const userMessage = message?.trim() || '';
    const userId = req.user?.userId || null;

    let actualSessionId = sessionId;
    if (userId && !actualSessionId) {
      try {
        const newSession = await createSession(userId, '新对话');
        actualSessionId = newSession._id;
      } catch (e) {
        console.error('[imageChat] 创建会话失败:', e.message);
      }
    }

    sse(res, { type: 'meta', sessionId: actualSessionId });

    const imageUrl = saveChatImage(imageBase64, userId);
    if (!imageUrl) {
      console.warn('[imageChat] 图片保存失败');
    }

    const saveAndEnd = async (replyText, ragInfo = null) => {
      if (userId && actualSessionId) {
        try {
          const msgContent = encodeImageContent(imageUrl, userMessage || '📷 发送了一张菜品图片');
          await saveChatHistory(userId, actualSessionId, msgContent, replyText, { subIntent: '图文对话', type: 'image_chat' });
        } catch (e) {
          console.error('[imageChat] saveChatHistory 失败:', e.message);
        }
      }
      sse(res, { type: 'done', ragInfo });
      res.end();
    };

    /* ═══ ① 安全拦截 ═══ */
    try {
      const { securityCheck } = await import('../../rag/ragSecurityCheck.js');
      const security = securityCheck(userMessage);
      if (security && !security.safe) {
        sse(res, { type: 'token', content: security.reason });
        await saveAndEnd(security.reason || '消息包含不安全内容');
        return;
      }
    } catch { /* 兜底 */ }

    /* ═══ ② 图片识别（阻塞，有7s超时保护） ═══ */
    sse(res, { type: 'status', content: '图片识别中…' });

    let recognition;
    try {
      recognition = await recognizeImage(imageBase64);
    } catch (e) {
      console.error('[imageChat] 识别失败:', e.message);
      sse(res, { type: 'error', content: '图片识别失败，请换一张清晰的图片重试' });
      await saveAndEnd('⚠️ 图片识别失败：' + (e.message || '请换一张清晰的图片重试'));
      return;
    }

    if (!recognition) {
      sse(res, { type: 'error', content: '图片识别失败，请换一张清晰的图片重试' });
      await saveAndEnd('图片识别服务异常，请换一张清晰的图片重试');
      return;
    }

    /* ═══ ③ 加载上下文（与识别串行，不并发） ═══ */
    sse(res, { type: 'status', content: 'AI 思考中…' });

    const [profileText, dietSummary, ragContext] = await Promise.all([
      loadProfile(userId),
      loadDietHistory(userId),
      loadRagContext(userMessage, recognition),
    ]);

    const recogText = buildRecognitionText(recognition);

    /* ═══ ④ LLM流式生成 ═══ */
    const systemPrompt = `你是专业营养健康AI助手。基于用户画像、图片识别结果、知识库，进行精准健康饮食问答。

【用户档案】
${profileText}

【饮食记录】
${dietSummary}

${recogText}

【知识库参考】
${ragContext || '无精确匹配'}

【回答规范】
1. 首先明确图片中识别到的是什么食物；
2. 立即排查用户过敏源，含致敏成分🔴红色预警；
3. 结合身体状况和饮食目标给出适配判断；
4. 给出食用量建议、最佳时段、优缺点分析；
5. 有健康风险必须明确提醒，并提供安全替代方案；
6. 贴合用户历史饮食习惯做个性化调整；
7. 严禁编造医疗诊断，仅做健康饮食科普；
8. 回答末尾标注 [risk_level: safe/warning/danger]`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage || '请帮我分析这张图片中的食物，结合我的身体状况给出饮食建议' },
    ];

    let fullReply = '';

    const llmResp = await axios({
      method: 'post',
      url: config.deepseek.apiUrl,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.deepseek.apiKey}`,
      },
      data: {
        model: config.deepseek.model,
        messages,
        temperature: 0.7,
        max_tokens: 2048,
        stream: true,
      },
      responseType: 'stream',
      timeout: 60000,
    });

    let sentDone = false;

    function sendDone() {
      if (sentDone) return;
      sentDone = true;

      sse(res, {
        type: 'done',
        ragInfo: {
          sources: ragContext ? [ragContext.slice(0, 200)] : [],
          riskLevel: (fullReply.match(/\[risk_level:\s*(safe|warning|danger)\]/i) || [])[1]?.toLowerCase() || 'unknown',
          duration: Date.now() - startTime,
        },
      });
      res.end();
    }

    llmResp.data.on('data', (chunk) => {
      const lines = chunk.toString().split('\n').filter(l => l.trim());
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const d = line.slice(6).trim();
        if (d === '[DONE]') return;
        try {
          const j = JSON.parse(d);
          const c = j.choices?.[0]?.delta?.content || '';
          if (c) { fullReply += c; sse(res, { type: 'token', content: c }); }
        } catch { /* skip */ }
      }
    });

    llmResp.data.on('end', async () => {
      if (userId && actualSessionId) {
        try {
          const msgContent = encodeImageContent(imageUrl, userMessage || '📷 发送了一张菜品图片');
          await saveChatHistory(userId, actualSessionId, msgContent, fullReply, { subIntent: '图文对话', type: 'image_chat' });
        } catch (e) {
          console.error('[imageChat] saveChatHistory 失败:', e.message);
        }
        try {
          await detectMemoryUpdates(userMessage, userId);
        } catch { /* ignore */ }
      }

      try {
        const m = new MemoryManager(userId);
        const tag = recognition.data?.mainDish?.name || '';
        await m.addSummary({
          summary: `[图文] 用户${tag ? `识别「${tag}」` : '发送图片'}，答:「${fullReply.slice(0, 200)}」`,
          tags: ['image_chat', tag, recognition.type].filter(Boolean),
          importance: 7,
        });
      } catch { /* ignore */ }

      sendDone();
    });

    llmResp.data.on('error', () => {
      sse(res, { type: 'error', content: 'AI回复生成失败' });
      if (!res.writableEnded) res.end();
    });

  } catch (error) {
    console.error('[imageChat] 全局异常:', error.message);
    if (!res.headersSent || !res.writableEnded) {
      sse(res, { type: 'error', content: '服务繁忙，请稍后重试' });
      sse(res, { type: 'done', ragInfo: null });
      res.end();
    }
  }
}

/* ── 上下文加载 ── */

async function loadProfile(userId) {
  let profile = {};
  if (!userId) return '暂无档案';

  try {
    const user = await findUser(userId);
    if (user) Object.assign(profile, { name: user.name || '', age: user.age, height: user.height, weight: user.weight, bmi: user.bmi });
  } catch { /* ignore */ }

  try {
    const mm = new MemoryManager(userId);
    const mp = await mm.getProfile();
    if (mp) profile = { ...mp, ...profile };
  } catch { /* ignore */ }

  try {
    const prefs = await getPreferences(userId);
    if (prefs) {
      profile.dietaryRestrictions = prefs.dietaryRestrictions || [];
      profile.tastePreference = prefs.tastePreference || '';
      profile.primaryGoal = prefs.primaryGoal || '';
      profile.cuisinePreference = prefs.cuisinePreference || '';
    }
  } catch { /* ignore */ }

  const allergies = Array.isArray(profile.allergies) ? profile.allergies : [];
  const conditions = Array.isArray(profile.conditions) ? profile.conditions : [];

  const p = [];
  if (profile.name) p.push(`昵称: ${profile.name}`);
  if (profile.age) p.push(`年龄: ${profile.age}岁`);
  if (profile.height && profile.weight) p.push(`身体: ${profile.height}cm/${profile.weight}kg (BMI ${profile.bmi || '?'})`);
  if (profile.primaryGoal) p.push(`目标: ${profile.primaryGoal}`);
  if (allergies.length) p.push(`⚠️过敏: ${allergies.join('、')}`);
  if (conditions.length) p.push(`⚠️状况: ${conditions.join('、')}`);
  if (profile.dietaryRestrictions?.length) p.push(`忌口: ${profile.dietaryRestrictions.join('、')}`);
  if (profile.tastePreference) p.push(`口味: ${profile.tastePreference}`);
  return p.length ? p.join('\n') : '暂无档案';
}

async function loadDietHistory(userId) {
  if (!userId) return '暂无记录';
  try {
    const now = new Date();
    const from = new Date(now); from.setDate(from.getDate() - 7);
    const logs = await getByUserAndDateRange(userId, fmt(from), fmt(now));
    if (!logs?.length) return '近7天暂无饮食记录';

    const today = fmt(now);
    const todayCals = logs.filter(l => l.date?.startsWith?.(today)).reduce((s, l) => s + (Number(l.calories) || 0), 0);
    const lines = logs.slice(0, 25).map(l => {
      const d = l.date ? l.date.slice(5) : '';
      const f = l.food_name || l.foodName || '';
      const c = l.calories ? `${l.calories}kcal` : '';
      return `[${d}] ${f} ${c}`.trim();
    }).filter(s => s.length > 3);
    return `近7天共${logs.length}条，今日已摄入${todayCals}kcal:\n${lines.join('\n')}`;
  } catch { return '暂无记录'; }
}

async function loadRagContext(userMessage, recognition) {
  try {
    const { retrieve } = await import('../../rag/ragRetriever.js');
    const query = userMessage || recognition?.data?.mainDish?.name || recognition?.summary || '';
    const results = await retrieve(query, 3);
    if (results?.length) return results.map(r => `[${r.source}] ${r.content}`).join('\n');
  } catch { /* ignore */ }
  return '';
}

function buildRecognitionText(rec) {
  if (rec.type === 'dish' && rec.data?.mainDish) {
    const m = rec.data.mainDish;
    let t = `【菜品识别】${m.name} (${m.confidence}%)\n参考热量:${m.calories || '未知'}kcal | 蛋白质:${m.protein || '?'}g | 碳水:${m.carbs || '?'}g | 脂肪:${m.fat || '?'}g`;
    if (rec.data.dishes?.length > 1) t += `\n其他: ${rec.data.dishes.slice(1).map(d => d.name).join('、')}`;
    return t;
  }
  if (rec.type === 'general' && rec.data?.objects) {
    const objs = rec.data.objects.slice(0, 5).map(o => `${o.keyword}(${o.score}%)`).join(', ');
    return `【通用识别】${objs}\n类别: ${rec.data.category || '通用'}`;
  }
  return `【识别结果】${rec.summary}`;
}

function fmt(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}