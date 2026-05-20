import { searchKnowledge, tokenize, getKnowledgeBase } from './ragLoader.js';

function retrieve(query, userProfile = {}, topK = 5) {
  let results = searchKnowledge(query, topK);

  if (userProfile.allergies?.length > 0 || userProfile.allergens?.length > 0) {
    results = ensureAllergyCoverage(results, userProfile, topK);
  }

  if (userProfile && Object.keys(userProfile).length > 0) {
    return applyPersonalizedFilter(results, query, userProfile);
  }

  return {
    items: results,
    riskLevel: assessOverallRisk(results),
    queryTokens: tokenize(query),
    personalized: false,
  };
}

function ensureAllergyCoverage(results, userProfile, topK) {
  const kb = getKnowledgeBase();
  const allergies = [...(userProfile.allergies || []), ...(userProfile.allergens || [])];
  if (!kb || allergies.length === 0) return results;

  const existingIds = new Set(results.map(r => r.id));
  const allergyEntries = [];

  for (const [kbName, entries] of Object.entries(kb.loaded)) {
    for (const entry of entries) {
      if (existingIds.has(entry.id)) continue;
      const entryTags = (entry.tags || []).join(' ').toLowerCase();
      for (const allergy of allergies) {
        if (entryTags.includes(allergy.toLowerCase()) || entry.content.toLowerCase().includes(allergy.toLowerCase())) {
          allergyEntries.push({ kbName, ...entry, score: 0.5 });
          break;
        }
      }
    }
  }

  const combined = [...results];
  for (const ae of allergyEntries) {
    if (!existingIds.has(ae.id)) {
      combined.push(ae);
      existingIds.add(ae.id);
    }
  }

  const sorted = combined.sort((a, b) => b.score - a.score);
  return sorted.slice(0, topK + 2);
}

function applyPersonalizedFilter(results, query, userProfile) {
  const filteredItems = [];
  const blockedItems = [];
  const warningItems = [];

  const allergies = [...(userProfile.allergies || []), ...(userProfile.allergens || [])];
  const conditions = userProfile.conditions || userProfile.diseases || [];
  const medications = userProfile.medications || [];
  const age = userProfile.age;
  const isPregnant = userProfile.isPregnant || userProfile.populationGroup === '孕妇';
  const isBreastfeeding = userProfile.isBreastfeeding || userProfile.populationGroup === '哺乳期';

  for (const item of results) {
    let riskFlag = null;
    let riskReason = '';

    if (allergies.length > 0) {
      const queryLower = query.toLowerCase();
      for (const allergy of allergies) {
        const allergyLower = allergy.toLowerCase();
        const triggers = getAllergyTriggers(allergy);
        const queryMentionsTrigger = triggers.some(t => queryLower.includes(t.toLowerCase())) ||
          queryLower.includes(allergyLower);
        if (item.content.toLowerCase().includes(allergyLower) && queryMentionsTrigger) {
          riskFlag = 'danger';
          riskReason = `用户已知过敏：${allergy}`;
          break;
        }
      }
    }

    if (!riskFlag && conditions.length > 0) {
      for (const condition of conditions) {
        const conditionLower = condition.toLowerCase();
        if (item.content.toLowerCase().includes(conditionLower) && item.content.includes('禁忌') || item.content.includes('禁止')) {
          riskFlag = 'warning';
          riskReason = `可能与用户状况 ${condition} 相关`;
          break;
        }
      }
    }

    if (!riskFlag && medications.length > 0) {
      for (const med of medications) {
        if (item.type === 'food_safety' && item.content.includes(med)) {
          riskFlag = 'warning';
          riskReason = `用户正在服用 ${med}`;
          break;
        }
      }
    }

    if (!riskFlag && isPregnant && item.type === 'disease_diet' && item.content.includes('孕妇')) {
      riskFlag = item.content.includes('禁止') || item.content.includes('禁忌') ? 'warning' : null;
      if (riskFlag) riskReason = '孕妇特殊关注';
    }

    if (riskFlag === 'danger') {
      blockedItems.push({ ...item, riskFlag, riskReason });
    } else if (riskFlag === 'warning') {
      warningItems.push({ ...item, riskFlag, riskReason });
    } else {
      filteredItems.push(item);
    }
  }

  const finalItems = [...blockedItems, ...warningItems, ...filteredItems];

  return {
    items: finalItems,
    riskLevel: assessOverallRisk(finalItems),
    queryTokens: tokenize(query),
    personalized: true,
    userAllergies: allergies,
    userConditions: conditions,
    blockedCount: blockedItems.length,
    warningCount: warningItems.length,
  };
}

function assessOverallRisk(items) {
  let maxRisk = 'safe';
  for (const item of items) {
    if (item.riskFlag === 'danger') return 'danger';
    if (item.riskFlag === 'warning') maxRisk = 'warning';
    if (item.type === 'food_safety' && item.tags?.includes('有毒') && item.tags?.includes('致命')) {
      return 'danger';
    }
  }
  return maxRisk;
}

function getAllergyTriggers(allergy) {
  const map = {
    '虾': ['虾', '螃蟹', '蟹', '龙虾', '皮皮虾', '虾米', '虾皮', '对虾', '基围虾', '蚝油', '海鲜酱油', '蟹黄', '蟹肉', '海鲜'],
    '螃蟹': ['虾', '螃蟹', '蟹', '龙虾', '虾米', '虾皮', '蚝油', '海鲜酱油', '蟹黄', '蟹肉', '海鲜'],
    '甲壳': ['虾', '螃蟹', '蟹', '龙虾', '皮皮虾', '虾米', '虾皮', '蚝油', '海鲜酱油', '海鲜'],
    '花生': ['花生', '花生酱', '花生油', '坚果'],
    '牛奶': ['牛奶', '酸奶', '奶酪', '黄油', '奶油', '奶粉', '乳清', '乳清蛋白', '奶茶', '奶', '乳制品'],
    '乳制品': ['牛奶', '酸奶', '奶酪', '黄油', '奶油', '奶粉', '乳清', '乳清蛋白', '奶'],
    '鸡蛋': ['鸡蛋', '蛋清', '蛋黄', '蛋羹', '蛋糕', '蛋黄酱', '蛋'],
    '大豆': ['大豆', '黄豆', '豆腐', '豆浆', '豆干', '腐竹', '酱油', '豆酱', '豆瓣酱', '豆'],
    '豆类': ['大豆', '黄豆', '豆腐', '豆浆', '豆干', '腐竹'],
    '麸质': ['小麦', '面粉', '面包', '面条', '馒头', '饺子皮', '馄饨皮', '蛋糕', '饼干', '啤酒', '面筋', '面'],
    '小麦': ['小麦', '面粉', '面包', '面条', '馒头', '饺子皮', '馄饨皮', '蛋糕', '面筋'],
    '坚果': ['核桃', '杏仁', '腰果', '开心果', '榛子', '松子', '夏威夷果', '碧根果', '坚果'],
    '核桃': ['核桃', '碧根果'],
    '杏仁': ['杏仁'],
    '腰果': ['腰果', '开心果'],
    '鱼': ['鱼', '三文鱼', '鲑鱼', '金枪鱼', '鳕鱼', '鲈鱼', '鲫鱼', '草鱼', '带鱼', '秋刀鱼', '鱼露', '鱼酱'],
    '海鲜': ['虾', '螃蟹', '蟹', '龙虾', '鱼', '三文鱼', '带鱼', '贝', '蚝油', '海鲜'],
  };
  return map[allergy] || [allergy];
}

export { retrieve, assessOverallRisk };