import { Router } from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import { getUserPreferences, saveUserPreferences } from '../controllers/userPreferencesController.js';

const router = Router();

router.get('/', authMiddleware, getUserPreferences);
router.post('/', authMiddleware, saveUserPreferences);

export default router;