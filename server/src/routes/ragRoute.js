import { Router } from 'express';
import { processRagQuery } from '../../rag/ragEngine.js';
import { securityCheck, formatSecurityResult, buildUserProfileForSecurity } from '../../rag/ragSecurityCheck.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/rag-query', authMiddleware, async (req, res) => {
  try {
    const { message } = req.body;
    const userId = req.user?.userId;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: '请输入查询内容' });
    }

    const userMessage = message.trim();

    let userProfile = {};
    if (userId) {
      userProfile = await buildUserProfileForSecurity(userId);
    }

    const result = await processRagQuery(userMessage, userProfile);

    res.json({
      success: true,
      answer: result.answer,
      riskLevel: result.riskLevel,
      sources: result.sources,
      blocked: result.blocked,
      ragSources: result.ragSources,
    });
  } catch (error) {
    console.error('[ragRoute] RAG查询失败:', error.message);
    res.status(500).json({ success: false, message: 'RAG查询服务内部错误' });
  }
});

router.get('/safety-check', authMiddleware, async (req, res) => {
  try {
    const { query } = req.query;
    const userId = req.user?.userId;

    if (!query) {
      return res.status(400).json({ success: false, message: '请提供query参数' });
    }

    let userProfile = {};
    if (userId) {
      userProfile = await buildUserProfileForSecurity(userId);
    }

    const checkResult = securityCheck(query, userProfile);

    res.json({
      success: true,
      safe: checkResult.safe,
      level: checkResult.level,
      blocks: checkResult.blocks,
      warnings: checkResult.warnings,
      formattedMessage: checkResult.safe ? null : formatSecurityResult(checkResult),
    });
  } catch (error) {
    console.error('[ragRoute] 安全检查失败:', error.message);
    res.status(500).json({ success: false, message: '安全检查服务内部错误' });
  }
});

export default router;