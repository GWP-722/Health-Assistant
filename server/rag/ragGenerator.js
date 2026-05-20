import axios from 'axios';
import config from '../src/config/index.js';

async function generateRagAnswer(userQuery, systemPrompt, userPrompt) {
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  const requestBody = {
    model: config.deepseek.model,
    messages,
    temperature: 0.3,
    max_tokens: 2000,
    stream: false,
  };

  try {
    const response = await axios.post(config.deepseek.apiUrl, requestBody, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.deepseek.apiKey}`,
      },
      timeout: 60000,
    });

    const rawContent = response.data.choices?.[0]?.message?.content || '';

    return parseRagResponse(rawContent);
  } catch (error) {
    console.error('[ragGenerator] LLM生成失败:', error.message);
    return {
      answer: '抱歉，AI服务暂时不可用，请稍后重试。',
      riskLevel: 'safe',
      sources: [],
      rawResponse: '',
    };
  }
}

function parseRagResponse(rawContent) {
  const answer = rawContent || '';

  let riskLevel = 'safe';
  if (/🚫|危险|禁止|严重|不能吃|不要吃|严禁/.test(answer)) {
    riskLevel = 'danger';
  } else if (/⚠|注意|谨慎|限量|适度|不宜|慎用|不建议大量/.test(answer)) {
    riskLevel = 'warning';
  }

  const sourceMatch = answer.match(/【知识来源】(.+)/);
  const sources = sourceMatch ? sourceMatch[1].split(/[,，、]/).map(s => s.trim()).filter(Boolean) : [];

  return {
    answer: answer.trim(),
    riskLevel,
    sources,
    rawResponse: rawContent,
  };
}

export { generateRagAnswer, parseRagResponse };