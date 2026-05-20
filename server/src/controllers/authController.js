import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { createUser, findById, updateUser } from '../models/User.js';
import { findOneByUsernameOrEmail } from '../models/User.js';
import MemoryManager from '../utils/memoryManager.js';

function generateToken(userId) {
  return jwt.sign(
    { userId: userId.toString() },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

/**
 * 用户注册
 * POST /api/auth/register
 */
export async function register(req, res, next) {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        message: '用户名、邮箱和密码不能为空'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: '密码至少需要6个字符'
      });
    }

    const existingUser = await findOneByUsernameOrEmail(username);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: '该用户名已被注册，请换一个试试'
      });
    }

    const existingEmail = await findOneByUsernameOrEmail(email);
    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: '该邮箱已被注册，请直接登录或使用其他邮箱'
      });
    }

    const newUser = await createUser({ username, email, password });

    const token = generateToken(newUser._id);
    initUserMemory(newUser._id, newUser.username);

    res.status(201).json({
      success: true,
      message: '注册成功！欢迎加入健康饮食助手',
      data: {
        token,
        user: {
          id: newUser._id,
          username: newUser.username,
          email: newUser.email,
          nickname: newUser.nickname,
        }
      }
    });

  } catch (error) {
    if (error.code === 11000) {
      const keyPattern = error.keyPattern || {};
      const field = keyPattern['邮箱'] ? '邮箱' : (keyPattern['用户名'] ? '用户名' : '信息');
      return res.status(409).json({
        success: false,
        message: `该${field}已被注册`
      });
    }
    next(error);
  }
}

/**
 * 用户登录
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: '请输入用户名和密码'
      });
    }

    const user = await findOneByUsernameOrEmail(username);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: '账号已被禁用，请联系管理员'
      });
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: '用户名或密码错误'
      });
    }

    await updateUser(user._id, { lastLoginAt: new Date() });

    const token = generateToken(user._id);
    initUserMemory(user._id, user.username);

    res.json({
      success: true,
      message: '登录成功',
      data: {
        token,
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          nickname: user.nickname,
        }
      }
    });

  } catch (error) {
    next(error);
  }
}

/**
 * 获取当前登录用户信息
 * GET /api/auth/me
 */
export async function getCurrentUser(req, res, next) {
  try {
    const user = await findById(req.user.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: '用户不存在'
      });
    }

    res.json({
      success: true,
      data: {
        id: user._id,
        username: user.username,
        email: user.email,
        nickname: user.nickname,
        healthGoal: user.healthGoal,
        createdAt: user.createdAt,
      }
    });

  } catch (error) {
    next(error);
  }
}

async function initUserMemory(userId, username) {
  try {
    const mm = new MemoryManager(userId);
    await mm.ensureInit({ username });
    console.log(`✅ 记忆目录已初始化: userId=${userId}, username=${username || '未知'}`);
  } catch (error) {
    console.error(`⚠️ 记忆初始化失败 (userId=${userId}):`, error.message);
  }
}
