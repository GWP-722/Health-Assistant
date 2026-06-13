import { listBySession, removeOne, deleteBySession } from '../models/ChatHistory.js';

export async function getBySession(req, res, next) {
  try {
    const userId = req.user.userId;
    const { sessionId } = req.query;

    if (!sessionId) {
      return res.status(400).json({ success: false, message: '缺少 sessionId 参数' });
    }

    const messages = await listBySession(userId, sessionId);
    res.json({ success: true, data: messages });

  } catch (error) {
    next(error);
  }
}

export async function deleteMessage(req, res, next) {
  try {
    const userId = req.user.userId;
    const { messageId } = req.params;

    await removeOne(messageId, userId);
    res.json({ success: true, message: '已删除' });

  } catch (error) {
    next(error);
  }
}

export async function deleteBySessionId(req, res, next) {
  try {
    const userId = req.user.userId;
    const { sessionId } = req.params;

    const result = await deleteBySession(sessionId, userId);
    res.json({ success: true, deletedCount: result.deletedCount });

  } catch (error) {
    next(error);
  }
}

export async function deleteAll(req, res, next) {
  try {
    const userId = req.user.userId;
    const { sessionId } = req.query;

    const { deleteMany } = await import('../models/ChatHistory.js');
    const result = await deleteMany(userId, sessionId || null);
    res.json({ success: true, deletedCount: result.deletedCount });

  } catch (error) {
    next(error);
  }
}

export default { getBySession, deleteMessage, deleteBySessionId, deleteAll };
