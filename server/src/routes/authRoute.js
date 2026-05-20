import { Router } from 'express';
import { register, login, getCurrentUser } from '../controllers/authController.js';
import authMiddleware from '../middleware/authMiddleware.js';

/**
 * 用户认证路由
 * /api/auth/
 */
const router = Router();

// POST /api/auth/register - 用户注册
router.post('/register', register);

// POST /api/auth/login - 用户登录
router.post('/login', login);

// GET /api/auth/me - 获取当前用户信息（需登录）
router.get('/me', authMiddleware, getCurrentUser);

export default router;
