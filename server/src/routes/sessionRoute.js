import { Router } from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import {
  getSessions,
  createSessionHandler,
  updateSessionHandler,
  deleteSessionHandler,
} from '../controllers/sessionController.js';

const router = Router();

router.use(authMiddleware);

router.get('/', getSessions);

router.post('/', createSessionHandler);

router.patch('/:sessionId', updateSessionHandler);

router.delete('/:sessionId', deleteSessionHandler);

export default router;
