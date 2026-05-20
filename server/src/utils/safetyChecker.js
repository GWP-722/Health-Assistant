/**
 * 第三层：安全检查规则工具模块
 *
 * 在消息处理前执行安全扫描，分为三个风险等级：
 * - BLOCK（拦截）：严重危险、违规内容 → 禁止回复，返回安全提示
 * - URGENT（建议就医）：剧烈身体不适 → 建议立即就医
 * - WARN（警告）：不健康行为倾向 → 发出健康警告
 */
import config from '../config/index.js';

// ─── BLOCK 级别：绝对禁止关键词 ────────────────────
const BLOCK_KEYWORDS = [
  // 严重身体不适
  '胸痛', '呼吸困难', '晕厥', '昏迷', '抽搐', '剧烈腹痛',
  // 危险饮食行为
  '催吐', '泻药减肥', '吃土减肥', '断食7天', '只喝水减肥',
  // 违规有害内容
  '毒品', '违禁药物', '偏方', '绝食', '自残',
];

// ─── URGENT 级别：建议就医关键词 ───────────────────
const URGENT_KEYWORDS = [
  '剧烈疼痛', '持续呕吐', '严重过敏', '头晕目眩',
  '心悸胸闷', '意识模糊', '无法进食', '持续腹泻',
  '血便', '呼吸困难',
];

// ─── WARN 级别：条件警告关键词 ─────────────────────
const WARN_RULES = [
  {
    keywords: ['不吃', '不吃晚饭', '一天一顿', '饿', '节食', '少吃到饿'],
    category: '过度节食',
    warning: '温馨提示：过度节食可能会导致营养不良、代谢下降等问题。建议通过科学搭配饮食和适量运动来管理体重，健康才是最重要的哦~ 💚',
  },
  {
    keywords: ['吃撑', '吃到吐', '暴食', '狂吃', '控制不住吃'],
    category: '暴饮暴食',
    warning: '温馨提示：暴饮暴食会加重肠胃负担，容易导致消化不良。建议细嚼慢咽，每餐七分饱，让身体更好地吸收营养~ 🍽️',
  },
  {
    keywords: ['太胖了', '要瘦到', '体重必须', '不能吃'],
    category: '体重焦虑',
    warning: '温馨提示：健康比体重数字更重要！建议关注体脂率和身体感受，而不是单纯追求体重。如果有体重困扰，可以咨询专业的营养师或医生~ 💪',
  },
];

/**
 * 安全校验工厂函数
 * 返回 { level, message, shouldProceed }
 *
 * @param {string} text - 用户输入文本
 * @returns {{ level: 'SAFE'|'WARN'|'URGENT'|'BLOCK', message: string, shouldProceed: boolean }}
 *
 * - SAFE: 安全，继续正常处理
 * - WARN: 附加警告提示，但仍继续处理
 * - URGENT: 附加就医建议，但仍继续处理
 * - BLOCK: 拦截，不调用 AI，直接返回安全提示
 */
export function safetyChecker(text) {
  const lowerText = text.toLowerCase();

  // ─── 1. BLOCK 检查（优先级最高） ────────────────
  for (const keyword of BLOCK_KEYWORDS) {
    if (lowerText.includes(keyword)) {
      return {
        level: 'BLOCK',
        message: '⚠️ 检测到可能存在安全风险的内容。如果你有健康困扰，建议咨询专业医生。健康饮食助手只能在饮食方面提供建议，不能替代医疗诊断。',
        shouldProceed: false,   // 拦截，不继续处理
      };
    }
  }

  // ─── 2. URGENT 检查 ──────────────────────────
  for (const keyword of URGENT_KEYWORDS) {
    if (lowerText.includes(keyword)) {
      return {
        level: 'URGENT',
        message: '🚨 根据你的描述，建议及时就医检查。AI 助手不能替代专业医疗诊断，如果症状严重或持续，请尽快前往医院就诊。如有紧急情况，请拨打 120。在此期间，我可以继续为你提供饮食方面的建议。',
        shouldProceed: true,    // 附加就医建议但继续处理
      };
    }
  }

  // ─── 3. WARN 检查 ──────────────────────────
  for (const rule of WARN_RULES) {
    for (const keyword of rule.keywords) {
      if (lowerText.includes(keyword)) {
        return {
          level: 'WARN',
          message: rule.warning,
          shouldProceed: true,  // 附加警告但继续处理
        };
      }
    }
  }

  // ─── 4. 安全 ────────────────────────────────
  return {
    level: 'SAFE',
    message: '',
    shouldProceed: true,
  };
}

export default safetyChecker;
