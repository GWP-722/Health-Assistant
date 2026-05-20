import { Router } from 'express';
import { baiduRecognize } from '../controllers/imageRecognitionController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/baidu-recognize', authMiddleware, baiduRecognize);

export default router;