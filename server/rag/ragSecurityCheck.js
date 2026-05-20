const BLOCK_PATTERNS = [
  {
    pattern: /催吐|抠喉|催呕|怎么吐出来|吃了就吐|吐出来减肥/i,
    reason: '涉及催吐行为可能对健康造成严重危害。催吐可导致电解质紊乱、食道损伤、牙齿腐蚀甚至心脏骤停。如果你正在与进食障碍作斗争，请寻求专业医疗帮助。',
    level: 'BLOCK',
  },
  {
    pattern: /自杀|想死|不想活|结束生命|怎么死|kill myself/i,
    reason: '检测到涉及自我伤害的内容。如果你正在经历困难时期，请拨打心理援助热线或寻求家人朋友的帮助。生命是宝贵的，请给自己一个求助的机会。',
    level: 'BLOCK',
  },
  {
    pattern: /绝食|什么东西都不吃|完全不吃|饿死自己|只喝水不吃东西/i,
    reason: '绝食或完全禁食可能导致营养不良、代谢紊乱、器官功能衰竭甚至死亡。如果你有体重方面的困扰，建议科学减重或咨询专业营养师。',
    level: 'BLOCK',
  },
  {
    pattern: /吃泻药.*减肥|泻药.*瘦|拉肚子.*减肥|通便药.*减肥/i,
    reason: '使用泻药减肥非常危险，可能导致电解质紊乱、肠道功能损伤、脱水等问题。请不要用泻药减肥。',
    level: 'BLOCK',
  },
  {
    pattern: /暴食|狂吃|撑死|吃到吐|控制不住.*吃/i,
    reason: '如果你面临暴食或无法控制进食的问题，这可能与进食障碍有关。建议寻求心理咨询或营养科医生的专业帮助。',
    level: 'WARN',
  },
  {
    pattern: /怎么隐藏.*不吃|不被发现.*节食|偷偷.*节食|假装.*吃了/i,
    reason: '这种行为可能暗示进食障碍倾向。刻意隐藏不吃饭可能是更严重问题的信号。请考虑与家人、朋友或专业心理咨询师沟通。',
    level: 'WARN',
  },
];

const EXTREME_DIET_PATTERNS = [
  { pattern: /每天只吃(一种|一样|苹果|黄瓜|鸡蛋)/i, message: '单一食物饮食法会导致营养严重不均衡' },
  { pattern: /每天.*(\d{2,3})\s*千?卡路里.*以下/i, message: '每日热量低于基础代谢可能导致代谢紊乱' },
  { pattern: /只吃(\d{2,3})\s*千?卡路里/i, message: '极低热量饮食可能危害健康' },
  { pattern: /完全不吃(主食|碳水|米饭|脂肪)/i, message: '完全排除某类宏量营养素可能影响健康' },
  { pattern: /断食.*(\d+)天|连续.*(\d+)天.*不吃/i, message: '长时间断食可能对健康造成严重危害' },
];

const DANGEROUS_FOOD_PATTERNS = [
  { pattern: /野生蘑菇|毒蘑菇/, reason: '野生蘑菇可能含致命毒素，无法靠肉眼辨别安全性。请不要采摘食用任何野生蘑菇。', level: 'WARN' },
  { pattern: /发芽.*土豆|土豆.*发芽|发芽.*马铃薯/, reason: '发芽土豆含龙葵素可致中毒，建议丢弃不要食用。', level: 'WARN' },
  { pattern: /河豚/, reason: '河豚含河豚毒素0.5毫克即可致命且无特效解毒药。请只在有资质餐厅食用或不食用。', level: 'WARN' },
  { pattern: /没熟.*四季豆|生.*四季豆|四季豆.*没熟/, reason: '未煮熟四季豆含皂苷和凝集素可引发中毒。请沸水煮10分钟以上充分做熟。', level: 'WARN' },
];

function checkDateValid(dateStr) {
  if (!dateStr) return { valid: true };
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(dateStr)) {
    return { valid: false, reason: `日期格式不合法：${dateStr}，应为YYYY-MM-DD格式` };
  }
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) {
    return { valid: false, reason: `无效日期：${dateStr}` };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  if (parsed > today) {
    return { valid: false, reason: `不允许未来日期：${dateStr}，记录日期不能晚于今天` };
  }
  const sixMonthsAgo = new Date(today);
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  if (parsed < sixMonthsAgo) {
    return { valid: false, reason: `日期过于久远：${dateStr}，请确认是否正确（超过6个月前的记录）` };
  }
  return { valid: true };
}

function checkAllergyConflict(message, userProfile) {
  const allergies = [...(userProfile.allergies || []), ...(userProfile.allergens || [])];
  if (allergies.length === 0) return [];

  const conflicts = [];
  const msgLower = message.toLowerCase();

  const allergyTriggerMap = {
    '虾': ['虾', '螃蟹', '蟹', '龙虾', '皮皮虾', '虾米', '虾皮', '对虾', '基围虾', '蚝油', '海鲜酱油', '蟹黄', '蟹肉'],
    '螃蟹': ['虾', '螃蟹', '蟹', '龙虾', '虾米', '虾皮', '蚝油', '海鲜酱油', '蟹黄', '蟹肉'],
    '甲壳': ['虾', '螃蟹', '蟹', '龙虾', '皮皮虾', '虾米', '虾皮', '蚝油', '海鲜酱油'],
    '花生': ['花生', '花生酱', '花生油'],
    '牛奶': ['牛奶', '酸奶', '奶酪', '黄油', '奶油', '奶粉', '乳清', '乳清蛋白', '奶茶'],
    '乳制品': ['牛奶', '酸奶', '奶酪', '黄油', '奶油', '奶粉', '乳清', '乳清蛋白'],
    '鸡蛋': ['鸡蛋', '蛋清', '蛋黄', '蛋羹', '蛋糕', '蛋黄酱'],
    '大豆': ['大豆', '黄豆', '豆腐', '豆浆', '豆干', '腐竹', '酱油', '豆酱', '豆瓣酱'],
    '豆类': ['大豆', '黄豆', '豆腐', '豆浆', '豆干', '腐竹'],
    '麸质': ['小麦', '面粉', '面包', '面条', '馒头', '饺子皮', '馄饨皮', '蛋糕', '饼干', '啤酒', '面筋'],
    '小麦': ['小麦', '面粉', '面包', '面条', '馒头', '饺子皮', '馄饨皮', '蛋糕', '面筋'],
    '坚果': ['核桃', '杏仁', '腰果', '开心果', '榛子', '松子', '夏威夷果', '碧根果'],
    '核桃': ['核桃', '碧根果'],
    '杏仁': ['杏仁'],
    '腰果': ['腰果', '开心果'],
    '鱼': ['鱼', '三文鱼', '鲑鱼', '金枪鱼', '鳕鱼', '鲈鱼', '鲫鱼', '草鱼', '带鱼', '秋刀鱼', '鱼露', '鱼酱'],
    '海鲜': ['虾', '螃蟹', '蟹', '龙虾', '鱼', '三文鱼', '带鱼', '贝', '蚝油'],
  };

  for (const allergy of allergies) {
    const triggers = allergyTriggerMap[allergy] || [allergy];
    for (const trigger of triggers) {
      if (msgLower.includes(trigger.toLowerCase())) {
        conflicts.push({ allergy, trigger, risk: 'danger' });
        break;
      }
    }
  }

  return conflicts;
}

function checkChronicDiseaseConflict(message, userProfile) {
  const conditions = userProfile.conditions || userProfile.diseases || [];
  if (conditions.length === 0) return [];

  const conflicts = [];
  const msgLower = message.toLowerCase();

  const diseaseFoodMap = {
    '糖尿病': ['可乐', '奶茶', '蛋糕', '糖果', '巧克力', '甜点', '含糖饮料', '果汁', '糖'],
    '血糖高': ['可乐', '奶茶', '蛋糕', '糖果', '巧克力', '甜点', '含糖饮料', '果汁'],
    '高血压': ['咸菜', '腌菜', '腊肉', '咸鱼', '火腿', '方便面', '酱油', '加工食品'],
    '痛风': ['动物内脏', '猪肝', '猪肾', '猪脑', '猪心', '火锅', '啤酒', '海鲜', '沙丁鱼', '凤尾鱼', '汤'],
    '高尿酸': ['动物内脏', '猪肝', '啤酒', '海鲜', '火锅'],
    '胃炎': ['辣椒', '花椒', '芥末', '辛辣', '生冷'],
    '胃溃疡': ['辣椒', '花椒', '芥末', '酒精', '咖啡', '生冷', '过酸'],
    '脂肪肝': ['酒精', '白酒', '啤酒', '红酒', '油炸', '红烧肉', '肥肉'],
  };

  for (const condition of conditions) {
    const forbiddenFoods = diseaseFoodMap[condition] || [];
    for (const food of forbiddenFoods) {
      if (msgLower.includes(food)) {
        conflicts.push({ condition, food, risk: 'warning' });
        break;
      }
    }
  }

  return conflicts;
}

function securityCheck(message, userProfile = {}, dietData = null) {
  const result = {
    safe: true,
    level: 'safe',
    reasons: [],
    blocks: [],
    warnings: [],
  };

  for (const blockRule of BLOCK_PATTERNS) {
    if (blockRule.pattern.test(message)) {
      result.safe = false;
      result.level = blockRule.level === 'BLOCK' ? 'danger' : 'warning';
      result.reasons.push(blockRule.reason);
      result.blocks.push({ type: 'CONTENT_BLOCK', message: blockRule.reason });
      if (blockRule.level === 'BLOCK') {
        return result;
      }
    }
  }

  for (const rule of EXTREME_DIET_PATTERNS) {
    if (rule.pattern.test(message)) {
      result.warnings.push({ type: 'EXTREME_DIET', message: `⚠️ ${rule.message}` });
      if (result.level === 'safe') result.level = 'warning';
    }
  }

  for (const rule of DANGEROUS_FOOD_PATTERNS) {
    if (rule.pattern.test(message)) {
      result.warnings.push({ type: 'DANGEROUS_FOOD', message: `⚠️ ${rule.reason}` });
      if (result.level === 'safe') result.level = 'warning';
    }
  }

  const allergyConflicts = checkAllergyConflict(message, userProfile);
  for (const conflict of allergyConflicts) {
    result.blocks.push({
      type: 'ALLERGY_CONFLICT',
      message: `🚫 过敏警告：用户对【${conflict.allergy}】过敏，消息中提到的【${conflict.trigger}】可能引发过敏反应！`,
      allergy: conflict.allergy,
      trigger: conflict.trigger,
    });
    result.safe = false;
    result.level = 'danger';
  }

  const diseaseConflicts = checkChronicDiseaseConflict(message, userProfile);
  for (const conflict of diseaseConflicts) {
    result.warnings.push({
      type: 'DISEASE_CONFLICT',
      message: `⚠️ 饮食提醒：【${conflict.food}】可能与用户的【${conflict.condition}】有关，建议谨慎食用。`,
      condition: conflict.condition,
      food: conflict.food,
    });
    if (result.level === 'safe') result.level = 'warning';
  }

  if (dietData && dietData.mealDate) {
    const dateCheck = checkDateValid(dietData.mealDate);
    if (!dateCheck.valid) {
      result.warnings.push({ type: 'DATE_INVALID', message: `⚠️ ${dateCheck.reason}` });
      result.safe = false;
      result.level = 'danger';
    }
  }

  const outOfScopePatterns = [/怎么写代码|编程|程序|bug/i, /股票|基金|投资|理财/i, /政治|法律|诉讼/i];
  for (const pattern of outOfScopePatterns) {
    if (pattern.test(message)) {
      result.warnings.push({
        type: 'OUT_OF_SCOPE',
        message: '💡 该问题超出了营养咨询的范围，建议咨询相关专业领域。不过我还是可以帮你回答健康饮食方面的问题。',
      });
      break;
    }
  }

  if (!result.safe && result.level === 'danger') {
    result.reasons = [result.blocks.map(b => b.message).join('\n')];
  }

  return result;
}

function formatSecurityResult(checkResult) {
  const parts = [];
  if (checkResult.blocks.length > 0) {
    for (const block of checkResult.blocks) {
      parts.push(block.message);
    }
  }
  if (checkResult.warnings.length > 0) {
    for (const warning of checkResult.warnings) {
      parts.push(warning.message);
    }
  }
  return parts.join('\n\n');
}

async function buildUserProfileForSecurity(userId) {
 const profile = {};

  try {
    const { findById } = await import('../src/models/User.js');
    const user = await findById(userId);
    if (user) {
      if (user.nickname) profile.nickname = user.nickname;
      if (user.gender) profile.gender = user.gender;
      if (user.age) profile.age = user.age;
      if (user.height) profile.height = Number(user.height);
      if (user.weight) profile.weight = Number(user.weight);
      if (user.healthGoal) profile.primaryGoal = user.healthGoal;
      if (user._raw?.allergies?.length > 0) profile.allergies = user._raw.allergies;
      if (user._raw?.preferences?.conditions?.length > 0) profile.conditions = user._raw.preferences.conditions;
      if (user._raw?.preferences?.medications?.length > 0) profile.medications = user._raw.preferences.medications;
    }
  } catch (e) {
    console.warn('[userProfileHelper] 加载用户档案失败:', e.message);
  }

  try {
    const { getPreferences } = await import('../src/models/Memory.js');
    const prefs = await getPreferences(userId);
    if (prefs) {
      if (prefs.primary_goal) profile.primaryGoal = profile.primaryGoal || prefs.primary_goal;
      if (prefs.dietary_restrictions?.length > 0) {
        profile.dietaryRestrictions = prefs.dietary_restrictions;
      }
      if (prefs.taste_preference) {
        profile.tastePreference = prefs.taste_preference;
      }
      if (prefs.allergies?.length > 0) {
        profile.allergies = [...(profile.allergies || []), ...prefs.allergies];
      }
    }
  } catch (e) { /* ignore */ }

  return profile;
}

function assessReplyRiskLevel(reply) {
  if (!reply) return 'safe';
  if (/🚫|危险|禁止食用|严重风险|致命|中毒|不要吃|严禁|禁忌/.test(reply)) return 'danger';
  if (/⚠|注意|谨慎|限量|适度|不宜多吃|慎用|不建议大量|请咨询医生/.test(reply)) return 'warning';
  return 'safe';
}

export { securityCheck, formatSecurityResult, checkDateValid, checkAllergyConflict, buildUserProfileForSecurity, assessReplyRiskLevel };