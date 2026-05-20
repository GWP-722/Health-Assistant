import supabase from '../config/supabase.js';
import {
  localInsertChatHistory,
  localListChatHistoryBySession,
  localDeleteChatMessage,
  localDeleteChatBySession,
  localDeleteAllChat,
} from '../utils/localStorage.js';
import { decodeImageContent } from '../utils/imageStorage.js';

const TABLE = 'chat_histories';

export async function listBySession(userId, sessionId, limit = 50) {
  try {
    const { data, error } = await supabase.from(TABLE).select('*').eq('user_id', userId).eq('session_id', sessionId).order('created_at', { ascending: true }).limit(limit);
    if (!error) return (data || []).map(r => {
      const decoded = decodeImageContent(r.content);
      return { _id: r.id, ...r, userId: r.user_id, sessionId: r.session_id, hasImage: r.has_image || !!decoded.imageUrl, content: decoded.content, imageUrl: decoded.imageUrl, createdAt: r.created_at };
    });
  } catch (e) {}
  return localListChatHistoryBySession(userId, sessionId, limit);
}

export async function insertMany(records) {
  const baseRows = records.map(r => ({ user_id: r.userId, session_id: r.sessionId, role: r.role, content: r.content, intent: r.intent || null, match_method: r.matchMethod || null }));

  try {
    const rowsWithImage = baseRows.map((r, i) => ({ ...r, has_image: records[i]?.hasImage || false }));
    const { error } = await supabase.from(TABLE).insert(rowsWithImage);
    if (!error) return;
  } catch {}

  try {
    const { error } = await supabase.from(TABLE).insert(baseRows);
    if (!error) return;
    console.error('[ChatHistory] Supabase insert 失败:', error.message);
  } catch (e) {
    console.error('[ChatHistory] Supabase insert 异常:', e.message);
  }

  return localInsertChatHistory(records);
}

export async function removeOne(messageId, userId) {
  try {
    const { error } = await supabase.from(TABLE).delete().eq('id', messageId).eq('user_id', userId);
    if (!error) return;
  } catch (e) {}
  return localDeleteChatMessage(messageId, userId);
}

export async function deleteMany(userId, sessionId) {
  try {
    let q = supabase.from(TABLE).delete().eq('user_id', userId);
    if (sessionId) q = q.eq('session_id', sessionId);
    const { error, count } = await q.select('id');
    if (!error) return { deletedCount: count || 0 };
  } catch (e) {}
  return localDeleteAllChat(userId, sessionId);
}

export async function deleteBySession(sessionId, userId) {
  try {
    const { error, count } = await supabase.from(TABLE).delete().eq('session_id', sessionId).eq('user_id', userId).select('id');
    if (!error) return { deletedCount: count || 0 };
  } catch (e) {}
  return localDeleteChatBySession(sessionId, userId);
}

export default { listBySession, insertMany, removeOne, deleteMany, deleteBySession };
