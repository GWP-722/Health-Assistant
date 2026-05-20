import { Router } from 'express';
import { getDietLogs, createDietLog, updateDietLog, deleteDietLog, estimateDietNutrition, getRecordDates } from '../controllers/dietLogController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = Router();

router.get('/calendar', authMiddleware, getRecordDates);
router.get('/', authMiddleware, getDietLogs);
router.post('/estimate', authMiddleware, estimateDietNutrition);
router.post('/', authMiddleware, createDietLog);
router.put('/:id', authMiddleware, updateDietLog);
router.delete('/:id', authMiddleware, deleteDietLog);

export default router;
