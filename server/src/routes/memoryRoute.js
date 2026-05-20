import { Router } from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import {
  upsertMemorySummary,
  upsertPreferences,
  getPreferences,
  insertDietLog,
  getDietLogs,
  insertFeedback,
  getRecentFeedbacks,
  getMemorySummary,
  getActiveUserIds,
} from '../models/Memory.js';

const router = Router();
router.use(authMiddleware);

router.get('/profile', async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const [prefs, summary, feedbacks] = await Promise.all([
      getPreferences(userId).catch(() => null),
      getMemorySummary(userId).catch(() => null),
      getRecentFeedbacks(userId, 10).catch(() => []),
    ]);

    res.json({
      success: true,
      data: {
        identity: {
          height: prefs?.target_weight || null,
          weight: null,
          conditions: [],
          allergies: prefs?.dietary_restrictions || [],
          goal: prefs?.primary_goal || '',
        },
        dietary: {
          favoriteFoods: prefs?.favorite_foods || [],
          dislikedFoods: prefs?.disliked_foods || [],
          dietaryRestrictions: prefs?.dietary_restrictions || [],
          tastePreference: prefs?.taste_preference || '',
          dietStyle: prefs?.diet_style || '',
      },
        health: {
          primaryGoal: prefs?.primary_goal || '',
          targetWeight: prefs?.target_weight || null,
          goalTimeline: prefs?.goal_timeline || '',
          dailyCalorieTarget: prefs?.daily_calorie_target || 2000,
          macroRatio: prefs?.macro_ratio || '',
        },
        summary: summary ? {
          recordedDays: summary.recordedDays || 0,
          totalRecords: summary.totalRecords || 0,
          avgCalories: summary.avgCalories || '暂无数据',
          topFoods: summary.topFoods || [],
          feedbacks: (feedbacks || []).map(f => ({ type: f.type, message: f.message, date: f.created_at })),
        } : null,
      }
    });

  } catch (error) {
    next(error);
  }
});

router.get('/context', async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const prefs = await getPreferences(userId).catch(() => null);

    res.json({
      success: true,
      data: {
        preferences: prefs ? {
          favoriteFoods: prefs.favorite_foods,
          dislikedFoods: prefs.disliked_foods,
          restrictions: prefs.dietary_restrictions,
          calorieTarget: prefs.daily_calorie_target,
        } : null,
        recentLogs: [],
      }
    });

  } catch (error) {
    next(error);
  }
});

router.get('/logs', async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const days = parseInt(req.query.days) || 7;
    const logs = await getDietLogs(userId, days);

    res.json({ success: true, data: logs });

  } catch (error) {
    next(error);
  }
});

router.post('/feedback', async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const { type, message } = req.body;
    await insertFeedback(userId, type, message || '');
    res.json({ success: true, message: '感谢反馈！' });

  } catch (error) {
    next(error);
  }
});

export default router;
