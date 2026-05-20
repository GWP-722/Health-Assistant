/**
 * 第一层：正则匹配词库工具模块
 *
 * 对 ≤20 字的短文本进行关键词包含匹配
 * 匹配成功后直接返回本地预设回复，不调用 DeepSeek API
 *
 * 设计目标：
 * - 覆盖日常寒暄、感谢、告别、帮助等高频简单对话
 * - 减少 DeepSeek API 调用次数，节省成本
 * - 响应速度极快（毫秒级本地匹配）
 */

// ─── 词库定义：类型 → 关键词列表 → 预设回复 ────────

const WORD_BANK = [
  // 寒暄问候
  {
    type: 'greeting',
    keywords: [
      '你好', '您好', '早上好', '中午好', '晚上好',
      'hi', 'hello', '嗨', '哈喽', '在吗', '早安', '下午好',
    ],
    reply: '你好！我是健康饮食助手，很高兴为你服务！有什么可以帮助你的吗？',
  },
  // 感谢确认
  {
    type: 'thanks',
    keywords: [
      '谢谢', '感谢', '多谢', '谢谢啦', '好的', '嗯嗯',
      '明白了', '懂了', '知道了', '收到', 'ok', '好嘞', '谢谢谢谢', '明白',
    ],
    reply: '不客气！如果还有其他问题，随时可以问我哦~',
  },
  // 告别
  {
    type: 'goodbye',
    keywords: [
      '再见', '拜拜', '拜', '先走了', '不聊了', '退下了',
      '告辞', 'bye', '走了', '晚安', '明天见', '下次见',
    ],
    reply: '再见！祝你饮食愉快，健康每一天！有需要随时回来找我~',
  },
  // 帮助（仅匹配纯粹的帮助询问，不含"帮我+动作"句式，后者交由 AI 处理）
  {
    type: 'help',
    keywords: [
      '你能做什么', '怎么用', '如何使用', '帮助',
      '有什么功能', '介绍一下', '说明书', '教程', '指南',
    ],
    reply: '我是健康饮食助手，可以帮你：\n1. 记录每日饮食\n2. 查询食物营养信息\n3. 提供个性化饮食推荐\n4. 回答健康饮食相关问题\n\n直接输入你的问题，我就可以帮你啦~',
  },
  // 否定拒绝
  {
    type: 'general_chat',
    keywords: [
      '不要', '不用了', '算了', '不用', '不需要', '不想要', '不用了谢谢', '取消吧',
    ],
    reply: '好的，没问题！如果之后有需要随时找我~',
  },
];

// ─── 短文本最大长度限制 ──────────────────────────
const MAX_SHORT_TEXT_LENGTH = 20;

/**
 * 正则匹配工厂函数
 *
 * @param {string} message - 用户输入文本
 * @returns {{ matched: boolean, type: string|null, reply: string|null }}
 * - matched: 是否匹配成功
 * - type: 匹配的意图类型
 * - reply: 预设回复文本（匹配成功时）
 */
export function regexMatcher(message) {
  // 仅对 20 字以内的短文本进行正则匹配
  if (message.length > MAX_SHORT_TEXT_LENGTH) {
    return { matched: false, type: null, reply: null };
  }

  // 转换为小写用于匹配（英文关键词）
  const lowerMessage = message.toLowerCase();

  // 遍历词库进行包含匹配
  for (const category of WORD_BANK) {
    for (const keyword of category.keywords) {
      // 包含匹配：用户输入包含关键词即命中
      if (lowerMessage.includes(keyword.toLowerCase())) {
        return {
          matched: true,
          type: category.type,
          reply: category.reply,
        };
      }
    }
  }

  // 未命中任何关键词
  return { matched: false, type: null, reply: null };
}

export default regexMatcher;
