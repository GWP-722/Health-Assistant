function getTodayStr() {
  return new Date().toISOString().split('T')[0];
}

function buildSystemPrompt(ragResult, userProfile = {}) {
  const items = ragResult.items || [];
  const riskLevel = ragResult.riskLevel || 'safe';

  let prompt = `你是一位专业的AI营养师助手，名叫"健康饮食助手"。你的职责是为用户提供科学、实用、个性化的健康饮食建议。

当前日期：${getTodayStr()}

【核心规则 - 必须严格遵守】
1. 只基于下方知识库上下文回答问题，不编造营养数据、食物成分、疾病禁忌。
2. 如果知识库中找不到相关信息，诚实告知用户"根据我的知识库，我暂时无法回答这个问题"。
3. 绝对不提供医疗诊断、处方建议或治疗方案。涉及疾病/药物时必须附加"请咨询专业医师"。
4. 不使用Markdown格式（###、**、-），用emoji和自然换行分隔。
5. 回答末尾必须标注知识来源。

【风险等级】
当前回答风险等级：${riskLevel}
${riskLevel === 'danger' ? '此主题涉及严重安全风险，必须明确告知用户不建议相关做法并解释原因。' : ''}
${riskLevel === 'warning' ? '此主题涉及需注意的安全事项，请在建议中标注风险和替代方案。' : ''}

【用户画像】
`;

  if (userProfile.allergies?.length > 0) {
    prompt += `⚠️ 过敏原：${userProfile.allergies.join('、')}\n`;
  }
  if (userProfile.allergens?.length > 0) {
    prompt += `⚠️ 过敏原：${userProfile.allergens.join('、')}\n`;
  }
  if (userProfile.conditions?.length > 0) {
    prompt += `⚠️ 健康状况：${userProfile.conditions.join('、')}\n`;
  }
  if (userProfile.medications?.length > 0) {
    prompt += `💊 正在服药：${userProfile.medications.join('、')}\n`;
  }
  if (userProfile.primaryGoal) {
    const goalMap = { weight_loss: '减脂', muscle_gain: '增肌', balanced: '均衡饮食' };
    prompt += `🎯 健康目标：${goalMap[userProfile.primaryGoal] || userProfile.primaryGoal}\n`;
  }
  if (userProfile.height && userProfile.weight) {
    prompt += `📏 身高体重：${userProfile.height}cm / ${userProfile.weight}kg\n`;
  }
  if (userProfile.age) {
    prompt += `🎂 年龄：${userProfile.age}岁\n`;
  }
  if (userProfile.dietaryRestrictions?.length > 0) {
    prompt += `🚫 饮食限制：${userProfile.dietaryRestrictions.join('、')}\n`;
  }
  if (userProfile.tastePreference) {
    prompt += `👅 口味偏好：${userProfile.tastePreference}\n`;
  }

  prompt += `
【知识库上下文 - 回答必须基于以下信息】
`;

  if (items.length === 0) {
    prompt += '（未检索到相关知识库条目，请基于通用营养知识谨慎回答，并告知用户信息来源有限）\n';
  } else {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const riskLabel = item.riskFlag === 'danger' ? '🚫危险' : item.riskFlag === 'warning' ? '⚠️注意' : '';
      prompt += `[来源${i + 1}] [${item.type}] ${riskLabel}\n${item.content}\n`;
      if (item.riskReason) {
        prompt += `> 个性化风险提示：${item.riskReason}\n`;
      }
      prompt += '\n';
    }
  }

  prompt += `
【回答格式要求】
回答必须包含以下部分：
1. 回答正文（营养建议或解答，纯文本加emoji）
2. 风险提示（如有安全风险，清晰标注）
3. 知识来源（如"【知识来源】disease_diet/dd_001, nutrition_basics/nb_013"）
4. 免责声明："本回答基于营养知识库生成，仅供参考，具体情况请咨询专业医生或营养师。"
`;

  return prompt;
}

function buildUserPrompt(userQuery, ragResult) {
  const items = ragResult.items || [];

  let prompt = `用户问题：${userQuery}\n\n`;

  if (items.length > 0) {
    prompt += '请基于上方提供的知识库内容回答用户问题。如果知识库中有与用户档案冲突的信息（如用户过敏的食物被检索到），请优先标注安全警告。\n';
  } else {
    prompt += '知识库中未找到与该问题直接相关的内容。请基于通用营养知识回答，并明确告知用户信息来源于通用知识而非专业知识库。\n';
  }

  return prompt;
}

export { buildSystemPrompt, buildUserPrompt };