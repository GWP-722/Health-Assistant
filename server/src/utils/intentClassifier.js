import axios from 'axios';
import config from '../config/index.js';

/**
 * 第二层：AI 意图识别提示词模板 + DeepSeek 分类调用
 *
 * 严格复用给定意图分类体系和子意图定义
 * 所属大类：基础对话 / 饮食记录 / 饮食查询 / 饮食推荐 / 普通对话
 *
 * 核心目标：让 DeepSeek 只做"意图分类 + 结构化提取"这个小任务，
 *           而非直接生成完整回答，以控制 Token 消耗
 */

/**
 * AI 意图分类的 System Prompt
 * 定义 AI 只做分类任务，按固定 JSON Schema 输出
 */
const INTENT_CLASSIFY_PROMPT = `你是一个意图分类助手。你需要根据用户消息，判断它属于以下哪个意图，并提取关键信息。

## 意图分类体系

| 大类 | 子意图 | 名称 | 用户示例 | 说明 |
|------|--------|------|----------|------|
| 基础对话 | greeting | 寒暄问候 | 「你好」「早上好」 | 用户打招呼 |
| 基础对话 | thanks | 感谢确认 | 「谢谢」「好的」 | 用户表达感谢 |
| 基础对话 | goodbye | 告别 | 「再见」「拜拜」 | 用户结束对话 |
| 基础对话 | help | 帮助请求 | 「你能做什么」 | 用户请求帮助 |
| 饮食记录 | food_log | 记录饮食 | 「我吃了鸡胸肉」「午餐吃了沙拉」 | 用户主动记录当前饮食 |
| 饮食记录 | water_log | 记录饮水 | 「我喝了两杯水」 | 用户记录饮水 |
| 饮食查询 | nutrition_query | 查询营养 | 「苹果热量多少」 | 查询食物营养信息 |
| 饮食查询 | history_query | 查询记录 | 「我昨晚吃了什么」「今天吃了多少热量」 | 查询过去的饮食记录 |
| 饮食推荐 | weight_loss | 减脂推荐 | 「我想减肥吃什么」 | 减脂饮食推荐 |
| 饮食推荐 | muscle_gain | 增肌推荐 | 「增肌吃什么好」 | 增肌饮食推荐 |
| 饮食推荐 | balanced_diet | 均衡饮食 | 「怎么吃才健康」 | 均衡饮食推荐 |
| 饮食推荐 | diet_plan | 饮食计划 | 「帮我制定一周饮食计划」 | 生成个性化的日/周饮食计划 |
| 普通对话 | general_chat | 普通对话 | 「今天天气不错」 | 不属于上述任何意图 |

## 优先级规则（严格遵守）
1. 查询优先：如果用户是在"提问/询问"过去吃了什么、吃了多少，属于 history_query，不是 food_log
2. 食物记录金标准 → food_log：
   - 用户明确说"吃了X"并用"帮我记录"/"记录一下"/"记一下"/"帮我记"/"记录下来"结尾 → 100% 是 food_log
   - 句式"我吃了X"、"X吃了Y"、无问号无"什么/多少" → 大概率是 food_log
   - 例如"我昨天早上吃了豆浆和油条，帮我记录一下" → 绝对是 food_log
3. 时间关键词"昨晚""昨天""前天""上周""之前"配合"吃了什么" → 一定是 history_query（查询）
4. 时间关键词"昨天""前天"配合"吃了X"，无问号 → 是 food_log（记录昨天吃的）
5. 营养查询：询问某种食物的营养信息，属于 nutrition_query
6. 推荐意图：用户表达目标并请求推荐时
7. 普通对话兜底：无法识别时作为普通对话

## 提取数据结构

饮食记录（food_log）: { "foodName": "食物名称", "mealType": "breakfast/lunch/dinner/snack", "quantity": "份量", "time": "用餐时间", "note": "备注" }
饮食记录（water_log）: { "quantity": "饮水量", "time": "饮水时间" }
饮食查询（nutrition_query）: { "foodName": "食物名", "queryType": "calorie/protein/all", "quantity": "份量" }
饮食查询（history_query）: { "queryDate": "用户问的日期描述，如昨天/今天/这周", "queryType": "detail/summary/calories" }
饮食推荐: { "goal": "weight_loss/muscle_gain/balanced", "dietaryPreference": "饮食偏好", "mealType": "餐次", "constraints": "限制条件" }
饮食计划: { "planType": "daily/weekly", "days": "天数", "goal": "目标", "mealCount": "每日餐次", "constraints": "特殊要求" }

## 输出要求
必须严格按以下 JSON 格式输出，不要输出任何其他内容：

{
  "intent": "大类",
  "subIntent": "子意图",
  "confidence": 0.90,
  "reasoning": "判断理由简短说明",
  "extractedData": { ... }
}`;

/**
 * 调用 DeepSeek 进行意图分类（不生成回复，仅分类）
 *
 * @param {string} userMessage - 用户原始消息
 * @returns {object} 意图分类结果 JSON
 */
export async function classifyIntentWithAI(userMessage) {
  const requestBody = {
    model: config.deepseek.model,
    messages: [
      { role: 'system', content: INTENT_CLASSIFY_PROMPT },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.3,   // 低温度确保分类稳定一致
    max_tokens: 500,    // 仅需分类结果，Token 用量很小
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
        timeout: 15000,
      }
    );

    const rawContent = response.data.choices?.[0]?.message?.content || '{}';

    // 尝试解析 JSON（DeepSeek 可能包裹在 ```json 代码块中）
    let jsonStr = rawContent.trim();
    const jsonMatch = jsonStr.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }

    const parsed = JSON.parse(jsonStr);
    return parsed;

  } catch (error) {
    console.error('❌ AI 意图分类失败:', error.message);
    // 分类失败时降级为普通对话
    return {
      intent: '基础对话',
      subIntent: 'general_chat',
      confidence: 0,
      reasoning: '意图分类失败，降级为普通对话',
      extractedData: {},
    };
  }
}

export default classifyIntentWithAI;
