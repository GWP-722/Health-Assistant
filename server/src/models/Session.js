import supabase from '../config/supabase.js';
import {
  localListSessionsByUser,
  localCreateSession,
  localUpdateSession,
  localDeleteSession,
  localFindSessionById,
} from '../utils/localStorage.js';

const TABLE = 'sessions';

export async function listByUser(userId) {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .eq('user_id', userId)
      .order('pinned', { ascending: false })
      .order('updated_at', { ascending: false });
    if (!error) return (data || []).map(r => ({ _id: r.id, ...r, userId: r.user_id, createdAt: r.created_at, updatedAt: r.updated_at }));
  } catch (e) {}
  return localListSessionsByUser(userId);
}

export async function create(userId, title) {
  try {
    const { data, error } = await supabase.from(TABLE).insert({ user_id: userId, title: title || '新对话' }).select('*').single();
    if (!error) return { _id: data.id, ...data, userId: data.user_id, createdAt: data.created_at, updatedAt: data.updated_at };
  } catch (e) {}
  return localCreateSession(userId, title);
}

export async function update(sessionId, userId, fields) {
  try {
    const { data, error } = await supabase.from(TABLE).update(fields).eq('id', sessionId).eq('user_id', userId).select('*').maybeSingle();
    if (!error && data) return { _id: data.id, ...data, userId: data.user_id, createdAt: data.created_at, updatedAt: data.updated_at };
  } catch (e) {}
  return localUpdateSession(sessionId, userId, fields);
}

export async function remove(sessionId, userId) {
  try {
    const { error } = await supabase.from(TABLE).delete().eq('id', sessionId).eq('user_id', userId);
    if (!error) return;
  } catch (e) {}
  return localDeleteSession(sessionId, userId);
}

export async function findById(sessionId, userId) {
  try {
    const { data, error } = await supabase.from(TABLE).select('*').eq('id', sessionId).eq('user_id', userId).maybeSingle();
    if (!error && data) return { _id: data.id, ...data, userId: data.user_id, createdAt: data.created_at, updatedAt: data.updated_at };
  } catch (e) {}
  return localFindSessionById(sessionId, userId);
}

export default { listByUser, create, update, remove, findById };
