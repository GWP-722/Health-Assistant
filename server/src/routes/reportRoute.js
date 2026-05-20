import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { getWeeklyReport, getAiEvaluation } from '../controllers/reportController.js';

const router = Router();

router.get('/weekly', authMiddleware, getWeeklyReport);
router.post('/ai-evaluation', authMiddleware, getAiEvaluation);

export default router;