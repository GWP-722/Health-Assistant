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
      return (data || []).map(r => ({
        _id: r.id, id: r.id,
        userId: r.user_id, mealDate: r.meal_date, mealType: r.meal_type,
        foodName: r.food_name, calories: Number(r.calories),
        protein: Number(r.protein) || 0, carbs: Number(r.carbs) || 0,
        fat: Number(r.fat) || 0, notes: r.notes || '',
        sessionId: r.session_id || null, createdAt: r.created_at,
      }));
    }
  } catch (e) { /* 降级到本地存储 */ }

  return localGetDietLogsByDate(userId, date);
}

export async function createOne(logData) {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        user_id: logData.userId,
        session_id: logData.sessionId || null,
        meal_date: logData.mealDate,
        meal_type: logData.mealType,
        food_name: logData.foodName,
        calories: logData.calories,
        protein: logData.protein || 0,
        carbs: logData.carbs || 0,
        fat: logData.fat || 0,
        notes: logData.notes || '',
      })
      .select('*')
      .single();

    if (!error) {
      return {
        _id: data.id, id: data.id,
        userId: data.user_id, mealDate: data.meal_date, mealType: data.meal_type,
        foodName: data.food_name, calories: Number(data.calories),
        protein: Number(data.protein) || 0, carbs: Number(data.carbs) || 0,
        fat: Number(data.fat) || 0, notes: data.notes || '',
        sessionId: data.session_id || null, createdAt: data.created_at,
      };
    }
  } catch (e) { /* 降级到本地存储 */ }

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
      return (data || []).map(r => ({
        _id: r.id, id: r.id,
        userId: r.user_id, mealDate: r.meal_date, mealType: r.meal_type,
        foodName: r.food_name, calories: Number(r.calories),
        protein: Number(r.protein) || 0, carbs: Number(r.carbs) || 0,
        fat: Number(r.fat) || 0, notes: r.notes || '',
        sessionId: r.session_id || null, createdAt: r.created_at,
      }));
    }
  } catch (e) { /* 降级 */ }

  return localGetDietLogsByDateRange(userId, startDate, endDate);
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
