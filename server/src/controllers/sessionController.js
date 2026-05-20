import * as Session from '../models/Session.js';

export async function getSessions(req, res, next) {
  try {
    const userId = req.user.userId;
    const sessions = await Session.listByUser(userId);
    res.json({ success: true, data: sessions });

  } catch (error) {
    next(error);
  }
}

export async function createSessionHandler(req, res, next) {
  try {
    const userId = req.user.userId;
    const { title } = req.body;
    const session = await Session.create(userId, title || '新对话');

    res.status(201).json({ success: true, data: session });

  } catch (error) {
    next(error);
  }
}

export async function updateSessionHandler(req, res, next) {
  try {
    const userId = req.user.userId;
    const { sessionId } = req.params;
    const { title, pinned } = req.body;

    const result = await Session.update(sessionId, userId, { title, pinned });

    if (!result) {
      return res.status(404).json({ success: false, message: '会话不存在' });
    }

    res.json({ success: true, data: result });

  } catch (error) {
    next(error);
  }
}

export async function deleteSessionHandler(req, res, next) {
  try {
    const userId = req.user.userId;
    const { sessionId } = req.params;

    await Session.remove(sessionId, userId);
    res.json({ success: true, message: '已删除' });

  } catch (error) {
    next(error);
  }
}

export default { getSessions, createSessionHandler, updateSessionHandler, deleteSessionHandler };
