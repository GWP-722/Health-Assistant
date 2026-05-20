import axios from 'axios';
import config from '../config/index.js';

const NUTRITION_PROMPT = `你是一个营养数据估算助手。根据用户提供的食物描述，估算其营养成分。

## 输出要求
严格按以下 JSON 数组格式输出，每个食物一个对象，不要输出任何其他内容：

[
  {
    "foodName": "具体食物名称",
    "mealType": "早餐/午餐/晚餐/加餐",
    "quantity": "份量描述",
    "calories": 200,
    "protein": 20.5,
    "carbs": 15.0,
    "fat": 8.0,
    "notes": "估算说明"
  }
]

## 估算规则
1. calories 为整数，protein/carbs/fat 保留1位小数，单位为克
2. 如果用户未指定具体数量，按常规一人份估算
3. 优先使用用户明确提供的份量（如"300克""一碗""两个"）
4. 如有不确定的，在 notes 中标注"估算值，仅供参考"
5. mealType 根据用户提到的时间推断：早上→早餐，中午→午餐，晚上→晚餐，其余→加餐
6. 如果用户提到了多个食物，分开列出每个食物`;

export async function estimateNutrition(userMessage, existingData = null) {
  const userContent = existingData
    ? `食物名: ${existingData.foodName || ''}\n份量: ${existingData.quantity || ''}\n餐次: ${existingData.mealType || ''}`
    : userMessage;

  const requestBody = {
    model: config.deepseek.model,
    messages: [
      { role: 'system', content: NUTRITION_PROMPT },
      { role: 'user', content: userContent },
    ],
    temperature: 0.3,
    max_tokens: 800,
    stream: false,
  };

  try {
    const response = await axios.post(config.deepseek.apiUrl, requestBody, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.deepseek.apiKey}`,
      },
      timeout: 15000,
    });

    const rawContent = response.data.choices?.[0]?.message?.content || '[]';
    let jsonStr = rawContent.trim();
    const jsonMatch = jsonStr.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (jsonMatch) jsonStr = jsonMatch[1].trim();

    return JSON.parse(jsonStr);
  } catch (error) {
    console.error('❌ 营养估算失败:', error.message);
    return [];
  }
}

export default estimateNutrition;
