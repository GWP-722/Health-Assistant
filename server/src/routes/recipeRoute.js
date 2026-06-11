/**
 * 食谱生成路由
 * POST /api/recipe/generate          - 根据食材生成食谱
 * POST /api/recipe/add-to-log        - 将食谱一键添加到饮食日志
 * POST /api/recipe/recognize-ingredients - 识别食材图片
 */

import { Router } from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import { generateRecipe, addRecipeToLog, recognizeIngredients } from '../controllers/recipeController.js';

const router = Router();

router.post('/generate', authMiddleware, generateRecipe);
router.post('/add-to-log', authMiddleware, addRecipeToLog);
router.post('/recognize-ingredients', authMiddleware, recognizeIngredients);

export default router;
