import { retrieve } from './ragRetriever.js';
import { buildSystemPrompt, buildUserPrompt } from './ragPromptBuilder.js';
import { generateRagAnswer } from './ragGenerator.js';
import { securityCheck, formatSecurityResult } from './ragSecurityCheck.js';
import { isInitialized } from './ragLoader.js';

async function processRagQuery(userMessage, userProfile = {}) {
  if (!isInitialized()) {
    return {
      answer: 'RAG知识库引擎尚未初始化，请稍后重试。',
      riskLevel: 'safe',
      sources: [],
      blocked: false,
      securityResult: null,
    };
  }

  const securityResult = securityCheck(userMessage, userProfile);

  if (!securityResult.safe && securityResult.level === 'danger') {
    const blockMessage = formatSecurityResult(securityResult);
    return {
      answer: blockMessage,
      riskLevel: 'danger',
      sources: [],
      blocked: true,
      securityResult,
    };
  }

  const ragResult = retrieve(userMessage, userProfile, 5);

  const systemPrompt = buildSystemPrompt(ragResult, userProfile);
  const userPrompt = buildUserPrompt(userMessage, ragResult);

  if (securityResult.warnings.length > 0) {
    const warningText = '\n\n【系统安全警告】\n' + securityResult.warnings.map(w => w.message).join('\n');
    const enhancedUserPrompt = userPrompt + warningText;
    const generated = await generateRagAnswer(userMessage, systemPrompt, enhancedUserPrompt);

    const finalRiskLevel = mergeRiskLevels(generated.riskLevel, securityResult.level, ragResult.riskLevel);

    return {
      ...generated,
      riskLevel: finalRiskLevel,
      blocked: false,
      securityResult,
      ragSources: {
        total: ragResult.items.length,
        items: ragResult.items.map(item => ({ id: item.id, type: item.type, score: item.score })),
      },
    };
  }

  const generated = await generateRagAnswer(userMessage, systemPrompt, userPrompt);

  const finalRiskLevel = mergeRiskLevels(generated.riskLevel, securityResult.level, ragResult.riskLevel);

  return {
    ...generated,
    riskLevel: finalRiskLevel,
    blocked: false,
    securityResult,
    ragSources: {
      total: ragResult.items.length,
      items: ragResult.items.map(item => ({ id: item.id, type: item.type, score: item.score })),
    },
  };
}

function mergeRiskLevels(llmLevel, securityLevel, ragLevel) {
  const priority = { danger: 3, warning: 2, safe: 1 };
  const levels = [
    { level: llmLevel, p: priority[llmLevel] || 0 },
    { level: securityLevel, p: priority[securityLevel] || 0 },
    { level: ragLevel, p: priority[ragLevel] || 0 },
  ];
  levels.sort((a, b) => b.p - a.p);
  return levels[0].level;
}

export { processRagQuery };