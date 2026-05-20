import { safetyChecker } from './safetyChecker.js';
import { regexMatcher } from './regexMatcher.js';
import { classifyIntentWithAI } from './intentClassifier.js';
import { insertMany as insertChatHistory } from '../models/ChatHistory.js';

export async function intentRecognizer(message, userId = null) {
  const safetyResult = safetyChecker(message);

  if (safetyResult.level === 'BLOCK') {
    return {
      level: 'BLOCK',
      safetyMessage: safetyResult.message,
      intent: null,
      subIntent: null,
      reply: safetyResult.message,
      matchMethod: 'regex',
      extractedData: null,
      shouldCallDeepSeek: false,
      reasoning: 'BLOCK 级别拦截：包含危险/违规关键词',
    };
  }

  const regexResult = regexMatcher(message);

  if (regexResult.matched) {
    return {
      level: safetyResult.level,
      safetyMessage: safetyResult.message,
      intent: '基础对话',
      subIntent: regexResult.type,
      reply: safetyResult.message
        ? `${safetyResult.message}\n\n${regexResult.reply}`
        : regexResult.reply,
      matchMethod: 'regex',
      extractedData: null,
      shouldCallDeepSeek: false,
      reasoning: `第一层正则匹配命中：类型=${regexResult.type}`,
    };
  }

  const intentResult = await classifyIntentWithAI(message);

  return {
    level: safetyResult.level,
    safetyMessage: safetyResult.message,
    intent: intentResult.intent || '基础对话',
    subIntent: intentResult.subIntent || 'general_chat',
    reply: null,
    matchMethod: 'ai',
    extractedData: intentResult.extractedData || {},
    shouldCallDeepSeek: true,
    reasoning: intentResult.reasoning || 'AI 意图分类',
    confidence: intentResult.confidence,
  };
}

export async function saveChatHistory(userId, sessionId, message, reply, intentInfo = {}) {
  if (!userId || !sessionId) return;

  try {
    const hasImage = intentInfo.type === 'image_chat';

    const records = [
      {
        userId,
        sessionId,
        role: 'user',
        content: message,
        intent: intentInfo.subIntent || null,
        matchMethod: intentInfo.matchMethod || null,
        hasImage,
      },
      {
        userId,
        sessionId,
        role: 'assistant',
        content: reply,
        intent: null,
        matchMethod: null,
        hasImage: false,
      },
    ];

    await insertChatHistory(records);
  } catch (error) {
    console.error('❌ 保存聊天历史失败:', error.message);
  }
}

export default intentRecognizer;
