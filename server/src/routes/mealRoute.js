/**
 * 外卖订单解析路由
 * POST /api/meal/parse-receipt - 解析订单截图
 * POST /api/meal/save-dishes    - 批量保存菜品到饮食日志
 */

import { Router } from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import { parseReceipt, saveDishes } from '../controllers/mealController.js';

const router = Router();

router.post('/parse-receipt', authMiddleware, parseReceipt);
router.post('/save-dishes', authMiddleware, saveDishes);

export default router;
