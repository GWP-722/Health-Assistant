import * as DietLog from '../models/DietLog.js';
import { estimateNutrition } from '../utils/nutritionEstimator.js';
import supabase from '../config/supabase.js';
import { clearUserReportCache } from '../utils/reportCache.js';

/** 本地日期格式化（避免 toISOString() 的 UTC 偏移） */
function fmtLocalDate(d) {
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export async function estimateDietNutrition(req, res, next) {
  try {
    const { foodName, quantity, mealType } = req.body;

    if (!foodName || !foodName.trim()) {
      return res.status(400).json({
        success: false,
        message: '请输入食物名称',
      });
    }

    const nutritionList = await estimateNutrition(null, {
      foodName: foodName.trim(),
      quantity: quantity || '一份',
      mealType: mealType || '加餐',
    });

    if (!nutritionList || nutritionList.length === 0) {
      return res.status(500).json({
        success: false,
        message: 'AI 估算失败，请手动填写',
      });
    }

    res.json({
      success: true,
      data: nutritionList[0],
    });

  } catch (error) {
    next(error);
  }
}

/**
 * 获取某月中有饮食记录的日期列表（供日历面板使用）
 * GET /api/diet-logs/calendar?year=2026&month=5
 */
export async function getRecordDates(req, res, next) {
  try {
    const userId = req.user.userId;
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const month = parseInt(req.query.month) || (new Date().getMonth() + 1);

    if (month < 1 || month > 12) {
      return res.status(400).json({ success: false, message: '月份需在1-12之间' });
    }

    // 查询该月所有饮食记录的日期
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = new Date(year, month, 0); // 下月第0天 = 本月最后一天
    const endDateStr = fmtLocalDate(endDate);

    const { data, error } = await supabase
      .from('diet_logs')
      .select('meal_date')
      .eq('user_id', userId)
      .gte('meal_date', startDate)
      .lte('meal_date', endDateStr)
      .order('meal_date');

    if (error) throw error;

    // 去重日期
    const dates = [...new Set((data || []).map(r => r.meal_date))];

    res.json({
      success: true,
      data: { dates, year, month },
    });

  } catch (error) {
    next(error);
  }
}

export async function getDietLogs(req, res, next) {
  try {
    const userId = req.user.userId;
    const { date, startDate, endDate } = req.query;

    // 日期范围查询（聊天窗口使用）
    if (startDate && endDate) {
      const logs = await DietLog.getByUserAndDateRange(userId, startDate, endDate);
      return res.json({
        success: true,
        data: { logs, stats: null },
      });
    }

    if (!date) {
      return res.status(400).json({
        success: false,
        message: '请提供日期参数（格式：YYYY-MM-DD），或 startDate + endDate',
      });
    }

    const logs = await DietLog.getByUserAndDate(userId, date);
    const stats = await DietLog.getStats(userId, date);

    res.json({
      success: true,
      data: { logs, stats },
    });

  } catch (error) {
    next(error);
  }
}

export async function createDietLog(req, res, next) {
  try {
    const userId = req.user.userId;
    const { mealDate, mealType, foodName, calories, protein, carbs, fat, notes, source, quantity } = req.body;

    if (!mealDate || !mealType || !foodName || calories === undefined || calories === null) {
      return res.status(400).json({
        success: false,
        message: '请填写完整信息：日期、餐次、食物名称、热量为必填项',
      });
    }

    // 日期格式校验：必须为 YYYY-MM-DD
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(mealDate)) {
      return res.status(400).json({
        success: false,
        message: '日期格式不正确，请使用 YYYY-MM-DD 格式',
      });
    }

    // 校验日期合法性（不能是无效日期如 2026-02-30）
    const parsedDate = new Date(mealDate + 'T00:00:00');
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: '日期不合法，请检查',
      });
    }

    // 禁止未来日期
    const todayStr = fmtLocalDate(new Date());
    if (mealDate > todayStr) {
      return res.status(400).json({
        success: false,
        message: '不能记录未来日期，请检查日期是否正确',
      });
    }

    const validTypes = ['早餐', '午餐', '晚餐', '加餐'];
    if (!validTypes.includes(mealType)) {
      return res.status(400).json({
        success: false,
        message: '餐次类型无效，请选择：早餐/午餐/晚餐/加餐',
      });
    }

    if (calories < 0) {
      return res.status(400).json({
        success: false,
        message: '热量不能为负数',
      });
    }

    const log = await DietLog.createOne({
      userId,
      mealDate,
      mealType,
      foodName: foodName.trim(),
      quantity: quantity || '',
      calories: Math.round(Number(calories)),
      protein: protein !== undefined ? Number(protein) : 0,
      carbs: carbs !== undefined ? Number(carbs) : 0,
      fat: fat !== undefined ? Number(fat) : 0,
      notes: notes || '',
      source: source || 'manual', // 前端传 manual，聊天AI传 chat
    });

    // 记录解析日志：原始输入 → 解析日期 → 最终存入日期
    console.log(`📝 [饮食记录] 来源=${log.source} 用户=${userId} 日期=${mealDate} 餐次=${mealType} 食物=${foodName} 热量=${Math.round(Number(calories))}kcal`);

    clearUserReportCache(userId);

    res.status(201).json({
      success: true,
      message: '记录成功',
      data: log,
    });

  } catch (error) {
    next(error);
  }
}

/**
 * 更新饮食记录
 * PUT /api/diet-logs/:id
 * 支持修改日期、餐次、食物名、热量，同步更新记忆系统
 */
export async function updateDietLog(req, res, next) {
  try {
    const userId = req.user.userId;
    const { id } = req.params;
    const { mealDate, mealType, foodName, calories, protein, carbs, fat, notes } = req.body;

    if (!id) {
      return res.status(400).json({ success: false, message: '请提供记录ID' });
    }

    // 日期校验
    if (mealDate) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(mealDate)) {
        return res.status(400).json({ success: false, message: '日期格式不正确' });
      }
      const todayStr = fmtLocalDate(new Date());
      if (mealDate > todayStr) {
        return res.status(400).json({ success: false, message: '不能设置未来日期' });
      }
    }

    if (mealType && !['早餐', '午餐', '晚餐', '加餐'].includes(mealType)) {
      return res.status(400).json({ success: false, message: '餐次类型无效' });
    }

    if (calories !== undefined && Number(calories) < 0) {
      return res.status(400).json({ success: false, message: '热量不能为负数' });
    }

    // 构建更新字段
    const updates = {};
    if (mealDate !== undefined) updates.meal_date = mealDate;
    if (mealType !== undefined) updates.meal_type = mealType;
    if (foodName !== undefined) updates.food_name = foodName.trim();
    if (calories !== undefined) updates.calories = Math.round(Number(calories));
    if (protein !== undefined) updates.protein = Number(protein);
    if (carbs !== undefined) updates.carbs = Number(carbs);
    if (fat !== undefined) updates.fat = Number(fat);
    if (notes !== undefined) updates.notes = notes;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: '没有需要更新的字段' });
    }

    const { data, error } = await supabase
      .from('diet_logs')
      .update(updates)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      return res.status(404).json({ success: false, message: '记录不存在或无权修改' });
    }

    const result = {
      _id: data.id, id: data.id,
      userId: data.user_id, mealDate: data.meal_date, mealType: data.meal_type,
      foodName: data.food_name, calories: Number(data.calories),
      protein: Number(data.protein) || 0, carbs: Number(data.carbs) || 0,
      fat: Number(data.fat) || 0, notes: data.notes || '',
      quantity: data.quantity || '',
      sessionId: data.session_id || null, source: data.source || 'manual',
      createdAt: data.created_at,
    };

    console.log(`✏️ [编辑记录] 用户=${userId} 记录ID=${id} 新日期=${result.mealDate} 新餐次=${result.mealType} 新食物=${result.foodName}`);

    clearUserReportCache(userId);

    res.json({
      success: true,
      message: '更新成功',
      data: result,
    });

  } catch (error) {
    next(error);
  }
}

export async function deleteDietLog(req, res, next) {
  try {
    const userId = req.user.userId;
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: '请提供记录ID',
      });
    }

    const deleted = await DietLog.removeOne(id, userId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: '记录不存在或无权删除',
      });
    }

    clearUserReportCache(userId);

    res.json({
      success: true,
      message: '删除成功',
    });

  } catch (error) {
    next(error);
  }
}
