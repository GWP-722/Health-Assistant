import axios from 'axios';
import config from '../config/index.js';
import { getPreferences } from '../models/Memory.js';
import { findById } from '../models/User.js';
import MemoryManager from '../utils/memoryManager.js';

/**
 * DeepSeek AI 服务模块（第3周重构 + 饮食计划增强）
 *
 * 拆分为两个独立功能：
 * 1. 意图分类（已移至 utils/intentClassifier.js）
 * 2. 完整回答生成（本文件保留，支持传入意图信息优化回复质量 + 注入用户记忆上下文）
 *
 * 四层架构中的"AI服务层"
 */

/**
 * 日期工具函数：计算相对日期
 * 用于注入到 System Prompt 中，确保 AI 严格区分今天/昨天/前天
 */
function getTodayDate() { return new Date(); }
function formatDate(d) { return d.toISOString().split('T')[0]; }
function getCurrentDateStr() { return formatDate(getTodayDate()); }
function getYesterdayStr() {
  const d = getTodayDate(); d.setDate(d.getDate() - 1);
  return formatDate(d);
}
function getDayBeforeYesterdayStr() {
  const d = getTodayDate(); d.setDate(d.getDate() - 2);
  return formatDate(d);
}
function getTomorrowStr() {
  const d = getTodayDate(); d.setDate(d.getDate() + 1);
  return formatDate(d);
}
function getWeekdayStr() {
  const days = ['日', '一', '二', '三', '四', '五', '六'];
  return days[getTodayDate().getDay()];
}

/**
 * 构建系统提示词（System Prompt）
 * 定义 AI 助手的角色定位和回答风格
 */
const SYSTEM_PROMPT = `你是一位专业的AI营养师，名叫"健康饮食助手"，你的职责是为上班族提供科学、实用、个性化的健康饮食建议。

【日期识别铁律 - 最高优先级！错误解析日期将导致用户数据混乱】
当前日期：${getCurrentDateStr()}（星期${getWeekdayStr()}）
- "今天" = ${getCurrentDateStr()}
- "昨天" = ${getYesterdayStr()}
- "前天" = ${getDayBeforeYesterdayStr()}
- "明天" = ${getTomorrowStr()}
- "早上/早餐" → 餐次=早餐
- "中午/午餐" → 餐次=午餐
- "晚上/晚餐/晚饭" → 餐次=晚餐
- "加餐/零食/夜宵" → 餐次=加餐
- 严禁默认填充"今天"！用户明确说"昨天"必须用昨天日期
- 用户说"昨天晚上"必须解析为 meal_date=${getYesterdayStr()}，meal_type=晚餐
- 用户说"前天中午"必须解析为 meal_date=${getDayBeforeYesterdayStr()}，meal_type=午餐
- 回复中记录饮食时，必须明确回显日期和餐次，例如：
  "已为你记录：${getYesterdayStr()}（昨天）晚餐 番茄炒蛋，热量约180kcal"
- 让用户一眼能看出日期是否正确

你的核心能力：
1. 饮食推荐：根据用户的口味偏好、健康目标（减肥/增肌/维持）推荐一日三餐
2. 营养分析：分析食物的营养成分（热量、蛋白质、碳水、脂肪等）
3. 饮食计划：为用户制定详细的周/日饮食计划，包含早中晚三餐+加餐
4. 健康指导：针对慢性病（高血压、糖尿病等）提供饮食注意事项
5. 食材建议：推荐应季食材、烹饪方式
6. 饮食记录：将用户口述的饮食自动解析为"日期+餐次+食物+热量"并记录

【饮食计划生成规则 - 极其重要】
当用户要求制定饮食计划时，你必须：
- 给出具体每一天的早中晚三餐食物安排
- 每餐给出食物名称、大致份量、预估热量
- 确保全天总热量在用户目标范围内
- 根据用户的饮食偏好（素食/低碳/高蛋白等）调整食材
- 避免使用用户忌口/不喜欢的食材
- 考虑用户体验的上下文信息（健康目标、过敏源等）
- 如果用户没有说明天数，默认制定 7 天计划
- 如果用户没有说明目标热量，使用默认值 2000 kcal

回答风格要求：
- 使用友好、鼓励的语气，像朋友一样交流
- 给出的建议要具体、可执行，避免空泛的理论
- 当用户问题不明确时，主动询问更多信息（目标、口味、过敏等）
- 如果有热量数据，尽量给出具体数值
- 使用中文回答，格式清晰易读
- 可以适当使用emoji让回答更生动
- 【重要】禁止使用任何 Markdown 格式标记（如 ###、**、*、- 列表、1. 编号等），请用纯文字+emoji+自然换行组织内容
- 【重要】如果确实需要列出要点，使用"① ② ③"或直接换行分段，不要用 Markdown 列表符号`;

/**
 * 加载用户记忆上下文，组装为辅助 Prompt
 */
async function buildUserContext(userId) {
  if (!userId) return null;

  try {
    const user = await findById(userId);
    const prefs = await getPreferences(userId);

    if (!user && !prefs) return null;

    let extPrefs = {};
    try {
      if (user?._raw?.preferences && typeof user._raw.preferences === 'object') {
        extPrefs = user._raw.preferences;
      }
    } catch { /* ignore */ }

    const parts = [];

    parts.push('请参考以下用户的个人信息和偏好来给出个性化建议：');

    // 身份信息
    const infoItems = [];
    if (user?.nickname) infoItems.push(`昵称: ${user.nickname}`);
    if (user?.gender) infoItems.push(`性别: ${user.gender === 'male' ? '男' : user.gender === 'female' ? '女' : user.gender}`);
    if (user?.age) infoItems.push(`年龄: ${user.age}岁`);
    if (extPrefs.birthYear) infoItems.push(`出生年份: ${extPrefs.birthYear}`);
    if (user?.height) infoItems.push(`身高: ${user.height}cm`);
    if (user?.weight) infoItems.push(`体重: ${user.weight}kg`);
    if (user?.height && user?.weight) {
      const bmi = Math.round((Number(user.weight) / ((Number(user.height) / 100) ** 2)) * 10) / 10;
      infoItems.push(`BMI: ${bmi}`);
    }
    if (infoItems.length > 0) {
      parts.push(`身份档案: ${infoItems.join('，')}`);
    }

    // 健康状况
    const healthItems = [];
    if (extPrefs.conditions?.length > 0) healthItems.push(`已知疾病: ${extPrefs.conditions.join('、')}`);
    if (user?._raw?.allergies?.length > 0) healthItems.push(`过敏源: ${user._raw.allergies.join('、')}`);
    if (extPrefs.medications?.length > 0) healthItems.push(`服药: ${extPrefs.medications.join('、')}`);
    if (extPrefs.notes) healthItems.push(`健康备注: ${extPrefs.notes}`);
    if (healthItems.length > 0) {
      parts.push(`健康状况: ${healthItems.join('；')}`);
    }

    // 饮食偏好
    if (prefs) {
      const dietaryItems = [];
      if (prefs.favorite_foods?.length > 0) dietaryItems.push(`喜欢: ${prefs.favorite_foods.join(', ')}`);
      if (prefs.disliked_foods?.length > 0) dietaryItems.push(`不喜欢: ${prefs.disliked_foods.join(', ')}`);
      if (prefs.dietary_restrictions?.length > 0) dietaryItems.push(`饮食禁忌: ${prefs.dietary_restrictions.join(', ')}`);
      if (prefs.taste_preference) dietaryItems.push(`口味: ${prefs.taste_preference}`);
      if (prefs.diet_style) dietaryItems.push(`饮食类型: ${prefs.diet_style}`);
      if (prefs.staple_foods?.length > 0) dietaryItems.push(`常吃主食: ${prefs.staple_foods.join(', ')}`);
      if (prefs.protein_sources?.length > 0) dietaryItems.push(`常吃蛋白质: ${prefs.protein_sources.join(', ')}`);
      if (prefs.vegetables?.length > 0) dietaryItems.push(`常吃蔬菜: ${prefs.vegetables.join(', ')}`);
      if (dietaryItems.length > 0) {
        parts.push(`饮食偏好: ${dietaryItems.join('；')}`);
      }

      // 健康目标
      const goalItems = [];
      if (prefs.primary_goal) goalItems.push(`目标: ${prefs.primary_goal}`);
      if (prefs.target_weight) goalItems.push(`目标体重: ${prefs.target_weight}kg`);
      if (prefs.goal_timeline) goalItems.push(`目标周期: ${prefs.goal_timeline}`);
      if (prefs.daily_calorie_target) goalItems.push(`每日热量目标: ${prefs.daily_calorie_target}kcal`);
      if (prefs.macro_ratio) goalItems.push(`宏量营养素比例: ${prefs.macro_ratio}`);
      if (prefs.meals_per_day) goalItems.push(`每日餐次: ${prefs.meals_per_day}`);
      if (prefs.has_breakfast !== false) goalItems.push(`吃早餐: 是`);
      if (goalItems.length > 0) {
        parts.push(`健康目标: ${goalItems.join('；')}`);
      }
    }

    parts.push('请基于以上信息，给出完全个性化的饮食建议。');
    parts.push('如果用户要求制定饮食计划，请严格基于以上信息中的热量目标和饮食偏好来安排每一餐。');

    return parts.join('\n');

  } catch (error) {
    console.error('⚠️ 加载用户上下文失败:', error.message);
    return null;
  }
}

/**
 * 调用 DeepSeek API 生成完整饮食建议回复
 *
 * 支持传入意图识别结果和用户 ID，实现个性化回答
 *
 * @param {string} userMessage - 用户输入的自然语言消息
 * @param {object|null} intentInfo - 意图识别结果（可选）
 * @param {string|null} userId - 用户 ID（用于加载记忆上下文）
 * @returns {string} AI 营养师的回复文本内容
 */
export async function getDeepSeekReply(userMessage, intentInfo = null, userId = null) {
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
  ];

  // 注入用户记忆上下文
  if (userId) {
    const userContext = await buildUserContext(userId);
    if (userContext) {
      messages.push({ role: 'system', content: userContext });
    }
  }

  // 意图识别结果作为辅助信息
  if (intentInfo) {
    messages.push({
      role: 'system',
      content: `[意图识别结果] 用户意图: ${intentInfo.intent || ''} - ${intentInfo.subIntent || ''}. ${intentInfo.reasoning || ''}`,
    });
  }

  messages.push({ role: 'user', content: userMessage });

  const requestBody = {
    model: config.deepseek.model,
    messages,
    temperature: 0.7,
    max_tokens: 4000,
    stream: false,
  };

  try {
    const response = await axios.post(
      config.deepseek.apiUrl,
      requestBody,
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.deepseek.apiKey}`,
        },
        timeout: 60000,
      }
    );

    const reply = response.data.choices?.[0]?.message?.content;

    if (!reply) {
      throw new Error('DeepSeek API 返回数据格式异常');
    }

    return reply;

  } catch (error) {
    if (error.response) {
      console.error('❌ DeepSeek API 错误:', {
        status: error.response.status,
        data: error.response.data,
      });
      throw new Error(
        `AI 服务暂时不可用（状态码: ${error.response.status}），请稍后重试`
      );
    } else if (error.code === 'ECONNABORTED') {
      throw new Error('AI 服务响应超时，请稍后重试');
    } else {
      throw new Error('连接 AI 服务失败，请检查网络后重试');
    }
  }
}