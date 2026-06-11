import supabase from '../config/supabase.js';
import {
  localGetDietLogsByDate,
  localCreateDietLogV2,
  localDeleteDietLogV2,
  localGetDietStatsV2,
  localGetDietLogsByDateRange,
} from '../utils/localStorage.js';

const TABLE = 'diet_logs';

export async function getByUserAndDate(userId, date) {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .eq('user_id', userId)
      .eq('meal_date', date)
      .order('created_at', { ascending: false });

    if (!error) {
      return (data || []).map(formatRow);
    }
  } catch (e) { /* 降级到本地存储 */ }

  return localGetDietLogsByDate(userId, date);
}

export async function createOne(logData) {
  try {
    console.log(`📥 [创建记录] userId=${logData.userId} date=${logData.mealDate} food=${logData.foodName}`);
    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        user_id: logData.userId,
        session_id: logData.sessionId || null,
        meal_date: logData.mealDate,
        meal_type: logData.mealType,
        food_name: logData.foodName,
        quantity: logData.quantity || '',
        calories: logData.calories,
        protein: logData.protein || 0,
        carbs: logData.carbs || 0,
        fat: logData.fat || 0,
        notes: logData.notes || '',
        source: logData.source || 'manual',
      })
      .select('*')
      .single();

    if (error) {
      console.warn(`⚠️ Supabase插入错误: ${error.message}`);
    } else {
      console.log(`✅ [创建成功] 记录ID=${data?.id}`);
    }

    if (!error && data) {
      return formatRow(data);
    }
  } catch (e) { 
    console.warn(`⚠️ 创建异常，降级到本地存储: ${e.message}`);
  }

  return localCreateDietLogV2(logData);
}

export async function removeOne(logId, userId) {
  try {
    const { error } = await supabase
      .from(TABLE)
      .delete()
      .eq('id', logId)
      .eq('user_id', userId);

    if (!error) return true;
  } catch (e) { /* 降级到本地存储 */ }

  return localDeleteDietLogV2(logId, userId);
}

export async function getStats(userId, date) {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('meal_type, calories')
      .eq('user_id', userId)
      .eq('meal_date', date);

    if (!error) {
      return calcStats(data || []);
    }
  } catch (e) { /* 降级到本地存储 */ }

  return localGetDietStatsV2(userId, date);
}

export async function getByUserAndDateRange(userId, startDate, endDate) {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .eq('user_id', userId)
      .gte('meal_date', startDate)
      .lte('meal_date', endDate)
      .order('meal_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (!error) {
      return (data || []).map(formatRow);
    }
  } catch (e) { /* 降级 */ }

  return localGetDietLogsByDateRange(userId, startDate, endDate);
}

function formatRow(r) {
  return {
    _id: r.id, id: r.id,
    userId: r.user_id, mealDate: r.meal_date, mealType: r.meal_type,
    foodName: r.food_name, quantity: r.quantity || '',
    calories: Number(r.calories) || 0,
    protein: Number(r.protein) || 0, carbs: Number(r.carbs) || 0,
    fat: Number(r.fat) || 0, notes: r.notes || '',
    sessionId: r.session_id || null, source: r.source || 'manual',
    createdAt: r.created_at,
  };
}

function calcStats(rows) {
  let totalCalories = 0;
  const mealStats = { '早餐': 0, '午餐': 0, '晚餐': 0, '加餐': 0 };

  for (const r of rows) {
    const cal = Number(r.calories) || 0;
    totalCalories += cal;
    if (mealStats[r.meal_type] !== undefined) {
      mealStats[r.meal_type] += cal;
    }
  }

  return { totalCalories, mealStats };
}

export default { getByUserAndDate, createOne, removeOne, getStats, getByUserAndDateRange };
