import { Router } from 'express';
import { getBySession, deleteMessage, deleteAll } from '../controllers/historyController.js';
import authMiddleware from '../middleware/authMiddleware.js';

/**
 * 聊天历史记录路由（Supabase 版）
 * 所有接口都需要登录认证
 */
const router = Router();

router.use(authMiddleware);

router.get('/', getBySession);

router.delete('/', deleteAll);

router.delete('/:messageId', deleteMessage);

export default router;
