/**
 * 记忆提取器
 *
 * 从用户记忆数据中提取与当前对话相关的信息
 * 三种策略：关键词匹配、上下文关联、趋势分析
 *
 * 提取结果作为 AI system prompt 的补充，辅助生成个性化回复
 * 优先使用记忆数据避免重复询问用户信息
 */

/**
 * 饮食相关关键词库
 * 用于快速判定当前对话是否与记忆中的某类信息相关
 */
const KEYWORD_CATEGORIES = {
  identity: [
    '我的名字', '我叫', '我是', '名字是', '怎么称呼',
    '身高', '体重', '几岁', '年龄', '多大',
    '生病', '病史', '过敏', '药物', '疾病', '症状',
  ],
  dietary: [
    '喜欢', '爱吃', '讨厌', '不喜欢', '想吃', '推荐',
    '口味', '偏咸', '偏甜', '偏辣', '清淡', '重口味',
    '素食', '荤食', '不吃', '禁忌',
  ],
  goal: [
    '减肥', '减脂', '增肌', '增重', '塑形', '健身',
    '目标', '计划', '周期', '瘦', '胖',
  ],
  meal: [
    '早餐', '午餐', '晚餐', '零食', '加餐', '夜宵',
    '今天吃', '明天吃', '食谱', '菜单',
  ],
  nutrition: [
    '热量', '卡路里', '蛋白', '碳水', '脂肪', '维生素',
    '矿物质', '纤维', '营养', '成分',
  ],
};

/**
 * 提取与当前消息相关的最相关记忆数据
 *
 * @param {string} userMessage - 用户当前消息
 * @param {object} preferences - preferences.json 数据
 * @param {Array} recentLogs - 最近 N 天饮食日志
 * @returns {object} { context: string, fields: object }
 */
export function extractRelevantMemories(userMessage, preferences, recentLogs = []) {
  if (!preferences) return { context: '', fields: {} };

  const lowerMsg = userMessage.toLowerCase();
  const relevant = {};
  const matchedCategories = [];

  // 策略1：关键词匹配
  for (const [category, keywords] of Object.entries(KEYWORD_CATEGORIES)) {
    const hit = keywords.some(kw => lowerMsg.includes(kw));
    if (hit) matchedCategories.push(category);
  }

  // 默认包含饮食和身份信息
  if (matchedCategories.length === 0) {
    matchedCategories.push('dietary', 'goal', 'identity');
  }

  // 提取对应字段
  for (const cat of matchedCategories) {
    switch (cat) {
      case 'identity':
        if (preferences.identity) {
          const id = preferences.identity;
          const parts = [];
          if (id.name) parts.push(`姓名：${id.name}`);
          if (id.height) parts.push(`身高：${id.height}cm`);
          if (id.weight) parts.push(`体重：${id.weight}kg`);
          if (id.bmi) parts.push(`BMI：${id.bmi}`);
          if (id.conditions?.length > 0) parts.push(`健康状况：${id.conditions.join('、')}`);
          if (id.allergies?.length > 0) parts.push(`过敏源：${id.allergies.join('、')}`);
          relevant.identity = parts;
        }
        break;

      case 'dietary':
        if (preferences.dietary) {
          const d = preferences.dietary;
          const parts = [];
          if (d.favoriteFoods?.length > 0) parts.push(`喜欢：${d.favoriteFoods.join('、')}`);
          if (d.dislikedFoods?.length > 0) parts.push(`不喜欢：${d.dislikedFoods.join('、')}`);
          if (d.dietaryRestrictions?.length > 0) parts.push(`限制：${d.dietaryRestrictions.join('、')}`);
          if (d.tastePreference) parts.push(`口味：${d.tastePreference}`);
          if (d.dietStyle) parts.push(`饮食风格：${d.dietStyle}`);
          relevant.dietary = parts;
        }
        break;

      case 'goal':
        if (preferences.health) {
          const h = preferences.health;
          const parts = [];
          if (h.primaryGoal) {
            const goalMap = { weight_loss: '减脂', muscle_gain: '增肌', balanced: '均衡饮食' };
            parts.push(`目标：${goalMap[h.primaryGoal] || h.primaryGoal}`);
          }
          if (h.dailyCalorieTarget) parts.push(`每日热量目标：${h.dailyCalorieTarget}kcal`);
          if (h.targetWeight) parts.push(`目标体重：${h.targetWeight}kg`);
          relevant.goal = parts;
        }
        break;

      case 'meal':
      case 'nutrition':
        // 策略2：上下文关联 - 提取最近饮食
        if (recentLogs.length > 0) {
          const recentFoods = new Set();
          let totalCals = 0;
          let mealCount = 0;

          for (const log of recentLogs) {
            for (const meal of (log.meals || [])) {
              if (meal.food) recentFoods.add(meal.food);
              totalCals += Number(meal.calories) || 0;
              mealCount++;
            }
          }

          const parts = [];
          if (recentFoods.size > 0) {
            const foods = [...recentFoods].slice(0, 10);
            parts.push(`最近饮食：${foods.join('、')}`);
          }
          if (mealCount > 0) {
            parts.push(`最近${recentLogs.length}天共记录${mealCount}餐，总热量约${totalCals}kcal`);
          }
          relevant.recentMeals = parts;
        }
        break;
    }
  }

  // 策略3：趋势分析 - 检查是否有反馈/纠正记录
  if (preferences.feedbackHistory?.length > 0) {
    const recentFeedback = preferences.feedbackHistory.slice(-5);
    const upCount = recentFeedback.filter(f => f.type === 'up').length;
    const downCount = recentFeedback.filter(f => f.type === 'down').length;
    if (downCount > 0) {
      relevant.feedback = [`近期反馈：${upCount}赞同 ${downCount}不赞同，请注意调整建议方向`];
    }
  }

  // 组装上下文文本
  const contextLines = [];
  for (const [category, lines] of Object.entries(relevant)) {
    if (lines && lines.length > 0) {
      if (category === 'importance') {
        contextLines.push(lines.join('\n'));
      } else {
        contextLines.push(`【${category}】${lines.join(' | ')}`);
      }
    }
  }

  return {
    context: contextLines.join('\n'),
    matchedCategories,
    fields: relevant,
  };
}

/**
 * 判断是否有新的偏好信息需要记录
 *
 * @param {string} userMessage - 用户当前消息
 * @param {string} intent - 意图大类
 * @param {string} subIntent - 子意图
 * @param {object} extractedData - AI 提取的结构化数据
 * @returns {object|null} 需要更新的字段，null 表示无需更新
 */
export function detectMemoryUpdates(userMessage, intent, subIntent, extractedData) {
  const updates = [];

  // 饮食记录 → food_log / water_log
  if (subIntent === 'food_log' && extractedData?.foodName) {
    updates.push({
      action: 'logDiet',
      data: {
        food: extractedData.foodName,
        mealType: extractedData.mealType || 'snack',
        quantity: extractedData.quantity || '',
        time: extractedData.time || '',
        note: extractedData.note || '',
        calories: extractCalories(extractedData),
      },
    });
  }

  if (subIntent === 'water_log' && extractedData?.quantity) {
    updates.push({
      action: 'logDiet',
      data: {
        food: '饮用水',
        mealType: 'water',
        quantity: extractedData.quantity,
        time: extractedData.time || '',
      },
    });
  }

  // 饮食推荐 → 用户表达目标→更新偏好
  if (subIntent === 'weight_loss' || subIntent === 'muscle_gain' || subIntent === 'balanced_diet') {
    const goalMap = { weight_loss: 'weight_loss', muscle_gain: 'muscle_gain', balanced_diet: 'balanced' };
    updates.push({
      action: 'updatePreferences',
      section: 'health',
      data: { primaryGoal: goalMap[subIntent] || subIntent },
    });
  }

  // 检查消息中是否包含个人信息（按 section 分类：identity / dietary / health）
  const identityPatterns = [
    // ─── identity section ───
    { regex: /(\d+)\s*cm|(\d+)\s*厘米/, field: 'height', section: 'identity', parser: (m) => parseInt(m[1] || m[2]) },
    { regex: /(\d+)\s*kg|(\d+)\s*公斤/, field: 'weight', section: 'identity', parser: (m) => parseInt(m[1] || m[2]) },
    { regex: /(\d{4})\s*年/, field: 'birthYear', section: 'identity', parser: (m) => parseInt(m[1]) },
    { regex: /(\d+)\s*岁/, field: 'age', section: 'identity', parser: (m) => parseInt(m[1]) },
    { regex: /我叫\s*([\u4e00-\u9fa5]{2,8})/, field: 'name', section: 'identity', parser: (m) => m[1] },
    { regex: /我是\s*([\u4e00-\u9fa5]{2,8})/, field: 'name', section: 'identity', parser: (m) => m[1] },
    { regex: /名字(?:是|叫)\s*([\u4e00-\u9fa5]{2,8})/, field: 'name', section: 'identity', parser: (m) => m[1] },
    { regex: /性别[\u4e00-\u9fa5]*?([男女])/, field: 'gender', section: 'identity', parser: (m) => m[1] === '男' ? 'male' : 'female' },
    // ─── identity + dietary（过敏既是身份也是饮食限制）───
    { regex: /对\s*([\u4e00-\u9fa5]{2,8})\s*过敏/, field: 'allergies', section: 'identity',
      parser: (m) => userMessage.includes(m[0]) ? [m[1]] : null },
    { regex: /过敏[^，,。.]*?([\u4e00-\u9fa5]{2,8})/, field: 'allergies', section: 'identity',
      parser: (m) => userMessage.includes('过敏') ? [m[1]] : null },
    // ─── health section ───
    { regex: /目标是\s*([\u4e00-\u9fa5]{2,4})/, field: 'primaryGoal', section: 'health',
      parser: (m) => ({ '减脂': 'weight_loss', '减肥': 'weight_loss', '增肌': 'muscle_gain', '均衡': 'balanced' }[m[1]] || m[1]) },
    // ─── dietary section ───
    { regex: /(?:不能吃|忌口|不吃|禁)\s*([\u4e00-\u9fa5]{2,8})/, field: 'dietaryRestrictions', section: 'dietary',
      parser: (m) => [m[1]] },
  ];

  for (const pattern of identityPatterns) {
    const match = userMessage.match(pattern.regex);
    if (match) {
      updates.push({
        action: 'updateIdentityAndPref',
        section: pattern.section,
        data: { [pattern.field]: pattern.parser(match) },
      });
    }
  }

  return updates.length > 0 ? updates : null;
}

/**
 * 从 extractedData 中提取热量值
 */
function extractCalories(data) {
  if (data.calories && !isNaN(Number(data.calories))) return Number(data.calories);

  // 常见食物热量估算
  const estimates = {
    '鸡胸肉': 110, '米饭': 116, '面包': 265, '鸡蛋': 70,
    '牛奶': 54, '苹果': 52, '香蕉': 91, '西兰花': 34,
    '三文鱼': 208, '牛肉': 125, '豆腐': 76, '面条': 110,
    '沙拉': 50, '燕麦': 65, '酸奶': 61, '坚果': 567,
    '红薯': 86, '玉米': 112, '虾': 99, '鸡腿': 181,
  };

  const foodLower = (data.foodName || data.food || '').toLowerCase();
  for (const [food, cal] of Object.entries(estimates)) {
    if (foodLower.includes(food)) return cal;
  }

  return 0;
}

export default { extractRelevantMemories, detectMemoryUpdates };
