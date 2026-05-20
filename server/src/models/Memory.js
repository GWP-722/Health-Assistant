import supabase from '../config/supabase.js';
import {
  localUpsertPreferences,
  localGetPreferences,
  localInsertDietLog,
  localGetDietLogs,
  localGetAllDietLogs,
  localInsertFeedback,
  localGetRecentFeedbacks,
  localInsertSafetyLog,
  localGetActiveUserIds,
} from '../utils/localStorage.js';

const SUMMARY = 'memory_summaries';
const PREFS = 'user_preferences';
const DIET = 'diet_logs';
const FB = 'feedbacks';
const SAFETY = 'safety_logs';
let tablesReady = null;

async function checkTables() {
  if (tablesReady !== null) return tablesReady;
  try {
    const { error } = await supabase.from(PREFS).select('count', { count: 'exact', head: true });
    tablesReady = !error;
    return tablesReady;
  } catch {
    tablesReady = false;
    return false;
  }
}

export async function upsertMemorySummary(userId, fields) {
  const ready = await checkTables();
  if (ready) {
    const row = { user_id: userId, week_start: fields.weekStart, week_end: fields.weekEnd, recorded_days: parseInt(fields.recordedDays) || 0, total_records: parseInt(fields.totalRecords) || 0, avg_calories: fields.avgCalories, top_foods: fields.topFoods, feedback_summary: fields.feedbackSummary, corrections: fields.corrections || [], safety_records: fields.safetyRecords || [], last_sync: new Date().toISOString() };
    const { data, error } = await supabase.from(SUMMARY).upsert(row, { onConflict: 'user_id' }).select('*').maybeSingle();
    if (error) throw error;
    return data;
  }
  return null;
}

export async function getMemorySummary(userId) {
  const ready = await checkTables();
  if (ready) {
    const { data, error } = await supabase.from(SUMMARY).select('*').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data;
  }
  return null;
}

export async function upsertPreferences(userId, section, data) {
  const ready = await checkTables();
  if (ready) {
    const existing = await getPreferences(userId);
    const merged = existing || { user_id: userId, favorite_foods: [], disliked_foods: [], dietary_restrictions: [], taste_preference: '', diet_style: '', staple_foods: [], protein_sources: [], vegetables: [], primary_goal: '', target_weight: null, goal_timeline: '', daily_calorie_target: 2000, macro_ratio: 'carb50_protein25_fat25', meals_per_day: 3, has_breakfast: true, common_questions: [] };
    for (const [key, value] of Object.entries(data)) {
      if (Array.isArray(value) && Array.isArray(merged[key])) { for (const item of value) { if (!merged[key].includes(item)) merged[key].push(item); } }
      else if (value !== null && value !== undefined && value !== '') { merged[key] = value; }
    }
    const { error } = await supabase.from(PREFS).upsert(merged, { onConflict: 'user_id' });
    if (error) throw error;
    return;
  }
  return localUpsertPreferences(userId, section, data);
}

export async function getPreferences(userId) {
  const ready = await checkTables();
  if (ready) {
    const { data, error } = await supabase.from(PREFS).select('*').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data;
  }
  return localGetPreferences(userId);
}

export async function insertDietLog(userId, log) {
  const ready = await checkTables();
  if (ready) {
    const { error } = await supabase.from(DIET).insert({ user_id: userId, log_date: new Date().toISOString().split('T')[0], food: log.food || '', meal_type: log.mealType || 'snack', quantity: log.quantity || '', calories: log.calories || 0, meal_time: log.time || '', note: log.note || '' });
    if (error) throw error;
    return;
  }
  return localInsertDietLog(userId, log);
}

export async function getDietLogs(userId, days = 7) {
  const ready = await checkTables();
  if (ready) {
    const since = new Date(); since.setDate(since.getDate() - days);
    const { data, error } = await supabase.from(DIET).select('*').eq('user_id', userId).gte('log_date', since.toISOString().split('T')[0]).order('log_date', { ascending: false });
    if (error) throw error;
    return (data || []).map(r => ({ id: r.id, date: r.log_date, food: r.food, mealType: r.meal_type, quantity: r.quantity, calories: r.calories, time: r.meal_time, note: r.note }));
  }
  return localGetDietLogs(userId, days);
}

export async function getAllDietLogs(userId, days = 30) {
  const ready = await checkTables();
  if (ready) {
    const since = new Date(); since.setDate(since.getDate() - days);
    const { data, error } = await supabase.from(DIET).select('*').eq('user_id', userId).gte('log_date', since.toISOString().split('T')[0]).order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  }
  return localGetAllDietLogs(userId, days);
}

export async function insertFeedback(userId, type, message) {
  const ready = await checkTables();
  if (ready) {
    const { error } = await supabase.from(FB).insert({ user_id: userId, type, message: message || '' });
    if (error) throw error;
    return;
  }
  return localInsertFeedback(userId, type, message);
}

export async function getRecentFeedbacks(userId, limit = 10) {
  const ready = await checkTables();
  if (ready) {
    const { data, error } = await supabase.from(FB).select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    return data || [];
  }
  return localGetRecentFeedbacks(userId, limit);
}

export async function insertSafetyLog(userId, message, level) {
  const ready = await checkTables();
  if (ready) {
    const { error } = await supabase.from(SAFETY).insert({ user_id: userId, log_date: new Date().toISOString().split('T')[0], message: (message || '').substring(0, 200), level });
    if (error) throw error;
    return;
  }
  return localInsertSafetyLog(userId, message, level);
}

export async function getActiveUserIds(days) {
  const ready = await checkTables();
  if (ready) {
    const since = new Date(); since.setDate(since.getDate() - days);
    const { data, error } = await supabase.from('sessions').select('user_id').gte('updated_at', since.toISOString());
    if (error) throw error;
    return [...new Set((data || []).map(r => r.user_id))];
  }
  return localGetActiveUserIds(days);
}

export default { upsertMemorySummary, getMemorySummary, upsertPreferences, getPreferences, insertDietLog, getDietLogs, getAllDietLogs, insertFeedback, getRecentFeedbacks, insertSafetyLog, getActiveUserIds };
