import { listBySession, removeOne } from '../models/ChatHistory.js';
import { deleteBySession } from '../models/ChatHistory.js';

const ChatHistory = { listBySession, removeOne, deleteBySession };

export async function getBySession(req, res, next) {
  try {
    const userId = req.user.userId;
    const { sessionId } = req.query;

    if (!sessionId) {
      return res.status(400).json({ success: false, message: '缺少 sessionId 参数' });
    }

    const messages = await ChatHistory.listBySession(userId, sessionId);
    res.json({ success: true, data: messages });

  } catch (error) {
    next(error);
  }
}

export async function deleteMessage(req, res, next) {
  try {
    const userId = req.user.userId;
    const { messageId } = req.params;

    await ChatHistory.removeOne(messageId, userId);
    res.json({ success: true, message: '已删除' });

  } catch (error) {
    next(error);
  }
}

export async function deleteBySessionId(req, res, next) {
  try {
    const userId = req.user.userId;
    const { sessionId } = req.params;

    const result = await ChatHistory.deleteBySession(sessionId, userId);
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
