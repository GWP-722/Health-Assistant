import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { findById } from '../models/User.js';

/**
 * JWT 认证中间件（Supabase 版）
 *
 * 从请求头 Authorization: Bearer <token> 中提取并验证 JWT Token
 * 验证通过后根据 Token 中的用户 ID 从 Supabase 查询用户信息
 * 将用户信息挂载到 req.user
 */
export async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: '未提供认证令牌，请先登录'
      });
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: '认证令牌格式错误'
      });
    }

    const decoded = jwt.verify(token, config.jwt.secret);

    const user = await findById(decoded.userId);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: '用户不存在或已被删除'
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: '账号已被禁用，请联系管理员'
      });
    }

    req.user = {
      userId: user._id,
      username: user.username,
      email: user.email,
      nickname: user.nickname,
    };

    next();

  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: '认证令牌无效，请重新登录'
      });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: '认证令牌已过期，请重新登录'
      });
    }
    next(error);
  }
}

export default authMiddleware;
