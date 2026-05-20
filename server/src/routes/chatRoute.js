import { Router } from 'express';
import { handleChat } from '../controllers/chatController.js';
import { handleChatStream } from '../controllers/streamController.js';
import { handleImageChat } from '../controllers/imageChatController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = Router();

/**
 * 可选鉴权中间件：Token存在→验证；不存在→游客
 */
async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  await authMiddleware(req, res, next);
}

// POST /api/chat - 普通对话（非流式）
router.post('/', optionalAuth, handleChat);

// POST /api/chat/stream - 流式对话（SSE打字机效果）
router.post('/stream', optionalAuth, handleChatStream);

// POST /api/chat-image - 图文混合流式对话（统一图像识别调度）
router.post('/chat-image', optionalAuth, handleImageChat);

export default router;
