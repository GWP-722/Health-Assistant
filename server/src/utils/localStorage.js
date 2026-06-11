import fs from 'fs-extra';
import path from 'path';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { decodeImageContent } from './imageStorage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '../../data');

/**
 * 本地文件存储（Supabase 表未创建时的降级方案）
 *
 * 当 Supabase 中表不存在时，自动使用文件系统存储用户数据
 * 表创建后，可通过 migrateToSupabase() 一键迁移
 */
class LocalStorage {
  async _ensureDir() {
    await fs.ensureDir(DATA_DIR);
  }

  async _readTable(tableName) {
    await this._ensureDir();
    const filePath = path.join(DATA_DIR, `${tableName}.json`);
    if (await fs.pathExists(filePath)) {
      const raw = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(raw);
    }
    return [];
  }

  async _writeTable(tableName, rows) {
    await this._ensureDir();
    const filePath = path.join(DATA_DIR, `${tableName}.json`);
    await fs.writeFile(filePath, JSON.stringify(rows, null, 2), 'utf-8');
  }

  async findOne(tableName, predicate) {
    const rows = await this._readTable(tableName);
    return rows.find(r => predicate(r)) || null;
  }

  async findById(tableName, id) {
    return this.findOne(tableName, r => r.id === id);
  }

  async find(tableName, predicate) {
    const rows = await this._readTable(tableName);
    return rows.filter(r => predicate(r));
  }

  async insert(tableName, row) {
    const rows = await this._readTable(tableName);

    if (tableName === 'profiles') {
      if (row.email) {
        const existing = rows.find(r => r.email === row.email);
        if (existing) {
          throw { code: '23505', message: `duplicate key value violates unique constraint "${tableName}_email_key"` };
        }
      }

      if (row.username) {
        const existingUser = rows.find(r => r.username === row.username);
        if (existingUser) {
          throw { code: '23505', message: `duplicate key value violates unique constraint "${tableName}_username_key"` };
        }
      }
    }

    rows.push(row);
    await this._writeTable(tableName, rows);
    return row;
  }

  async update(tableName, id, fields) {
    const rows = await this._readTable(tableName);
    const idx = rows.findIndex(r => r.id === id);
    if (idx === -1) return null;
    rows[idx] = { ...rows[idx], ...fields };
    await this._writeTable(tableName, rows);
    return rows[idx];
  }

  async delete(tableName, id) {
    const rows = await this._readTable(tableName);
    const filtered = rows.filter(r => r.id !== id);
    await this._writeTable(tableName, filtered);
  }

  async count(tableName, predicate) {
    const rows = await this._readTable(tableName);
    return rows.filter(r => predicate(r)).length;
  }

  async insertMany(tableName, records) {
    const rows = await this._readTable(tableName);
    rows.push(...records);
    await this._writeTable(tableName, rows);
  }

  async deleteMany(tableName, predicate) {
    const rows = await this._readTable(tableName);
    const kept = rows.filter(r => !predicate(r));
    const deleted = rows.length - kept.length;
    await this._writeTable(tableName, kept);
    return { count: deleted };
  }
}

const storage = new LocalStorage();

export async function localCreateUser({ username, email, password }) {
  const salt = await bcrypt.genSalt(12);
  const hashedPassword = await bcrypt.hash(password, salt);
  const id = `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  const user = {
    id,
    username: username.toLowerCase(),
    email: email.toLowerCase(),
    password: hashedPassword,
    nickname: username,
    gender: '',
    age: null,
    height: null,
    weight: null,
    health_goal: '',
    is_active: true,
    last_login: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await storage.insert('profiles', user);
  return formatUser(user);
}

export async function localFindOneByUsernameOrEmail(login) {
  const lower = login.toLowerCase();
  return storage.findOne('profiles', r => r.username === lower || r.email === lower).then(r => r ? formatUser(r) : null);
}

export async function localFindByUsername(username) {
  return storage.findOne('profiles', r => r.username === username.toLowerCase()).then(r => r ? formatUser(r) : null);
}

export async function localFindByEmail(email) {
  return storage.findOne('profiles', r => r.email === email.toLowerCase()).then(r => r ? formatUser(r) : null);
}

export async function localFindById(id) {
  return storage.findById('profiles', id).then(r => r ? formatUser(r) : null);
}

export async function localUpdateUser(id, fields) {
  const updateFields = {};
  if (fields.lastLoginAt) updateFields.last_login = fields.lastLoginAt instanceof Date ? fields.lastLoginAt.toISOString() : fields.lastLoginAt;
  if (fields.isActive !== undefined) updateFields.is_active = fields.isActive;
  if (fields.healthGoal !== undefined) updateFields.health_goal = fields.healthGoal;
  if (fields.nickname !== undefined) updateFields.nickname = fields.nickname;
  if (fields.gender !== undefined) updateFields.gender = fields.gender;
  if (fields.age !== undefined) updateFields.age = fields.age;
  if (fields.height !== undefined) updateFields.height = fields.height;
  if (fields.weight !== undefined) updateFields.weight = fields.weight;

  return storage.update('profiles', id, updateFields).then(r => r ? formatUser(r) : null);
}

export async function localComparePassword(user, plainPassword) {
  const raw = user._raw || user;
  return bcrypt.compare(plainPassword, raw.password || '');
}

function formatUser(row) {
  return {
    _id: row.id,
    id: row.id,
    username: row.username,
    email: row.email,
    password: row.password,
    nickname: row.nickname || row.username,
    gender: row.gender || '',
    age: row.age,
    height: row.height,
    weight: row.weight,
    healthGoal: row.health_goal || '',
    isActive: row.is_active !== false,
    lastLoginAt: row.last_login,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    _raw: row,
    comparePassword: async function (pwd) {
      return bcrypt.compare(pwd, row.password);
    },
  };
}

export async function localListSessionsByUser(userId) {
  return storage.find('sessions', r => r.user_id === userId)
    .then(rows => rows
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || new Date(b.updated_at) - new Date(a.updated_at))
      .map(r => ({ ...r, _id: r.id, userId: r.user_id, createdAt: r.created_at, updatedAt: r.updated_at }))
    );
}

export async function localCreateSession(userId, title) {
  const id = `sess_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const session = {
    id, user_id: userId, title: title || '新对话', pinned: false,
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  };
  await storage.insert('sessions', session);
  return { ...session, _id: id, userId, createdAt: session.created_at, updatedAt: session.updated_at };
}

export async function localUpdateSession(sessionId, userId, fields) {
  return storage.update('sessions', sessionId, fields).then(r => r ? { ...r, _id: r.id, userId: r.user_id, createdAt: r.created_at, updatedAt: r.updated_at } : null);
}

export async function localDeleteSession(sessionId, userId) {
  return storage.delete('sessions', sessionId);
}

export async function localFindSessionById(sessionId, userId) {
  return storage.findOne('sessions', r => r.id === sessionId && r.user_id === userId)
    .then(r => r ? { ...r, _id: r.id, userId: r.user_id, createdAt: r.created_at, updatedAt: r.updated_at } : null);
}

export async function localInsertChatHistory(records) {
  const rows = records.map(r => ({
    id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    user_id: r.userId,
    session_id: r.sessionId,
    role: r.role,
    content: r.content,
    intent: r.intent || null,
    match_method: r.matchMethod || null,
    has_image: r.hasImage || false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));
  await storage.insertMany('chat_histories', rows);
}

export async function localListChatHistoryBySession(userId, sessionId, limit) {
  const rows = await storage.find('chat_histories', r => r.user_id === userId && r.session_id === sessionId);
  return rows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .slice(-(limit || 50))
    .map(r => {
      const decoded = decodeImageContent(r.content);
      return { id: r.id, _id: r.id, userId: r.user_id, sessionId: r.session_id, role: r.role, content: decoded.content, imageUrl: decoded.imageUrl, hasImage: r.has_image || !!decoded.imageUrl, createdAt: r.created_at, intent: r.intent, matchMethod: r.match_method };
    });
}

export async function localDeleteChatMessage(messageId, userId) {
  return storage.delete('chat_histories', messageId);
}

export async function localDeleteChatBySession(sessionId, userId) {
  return storage.deleteMany('chat_histories', r => r.session_id === sessionId && r.user_id === userId);
}

export async function localDeleteAllChat(userId, sessionId) {
  if (sessionId) {
    return storage.deleteMany('chat_histories', r => r.user_id === userId && r.session_id === sessionId);
  }
  return storage.deleteMany('chat_histories', r => r.user_id === userId);
}

export async function localUpsertPreferences(userId, section, data) {
  const existing = await storage.findOne('user_preferences', r => r.user_id === userId);
  const merged = existing || {
    id: `pref_${userId}`, user_id: userId,
    favorite_foods: [], disliked_foods: [], dietary_restrictions: [],
    taste_preference: '', diet_style: '', staple_foods: [], protein_sources: [], vegetables: [],
    primary_goal: '', target_weight: null, goal_timeline: '',
    daily_calorie_target: 2000, macro_ratio: 'carb50_protein25_fat25',
    meals_per_day: 3, has_breakfast: true, common_questions: [],
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  };

  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value) && Array.isArray(merged[key])) {
      for (const item of value) {
        if (!merged[key].includes(item)) merged[key].push(item);
      }
    } else if (value !== null && value !== undefined && value !== '') {
      merged[key] = value;
    }
  }

  if (existing) {
    await storage.update('user_preferences', existing.id, merged);
  } else {
    await storage.insert('user_preferences', merged);
  }
}

export async function localGetPreferences(userId) {
  return storage.findOne('user_preferences', r => r.user_id === userId);
}

export async function localInsertDietLog(userId, log) {
  const id = `diet_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  await storage.insert('diet_logs', {
    id, user_id: userId,
    log_date: new Date().toISOString().split('T')[0],
    food: log.food || '',
    meal_type: log.mealType || 'snack',
    quantity: log.quantity || '',
    calories: log.calories || 0,
    meal_time: log.time || '',
    note: log.note || '',
    created_at: new Date().toISOString(),
  });
}

export async function localGetDietLogs(userId, days) {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceStr = since.toISOString().split('T')[0];
  return storage.find('diet_logs', r => r.user_id === userId && r.log_date >= sinceStr)
    .then(rows => rows.sort((a, b) => b.log_date.localeCompare(a.log_date)));
}

export async function localGetAllDietLogs(userId, days) {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceStr = since.toISOString().split('T')[0];
  return storage.find('diet_logs', r => r.user_id === userId && r.log_date >= sinceStr)
    .then(rows => rows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)));
}

export async function localInsertFeedback(userId, type, message) {
  const id = `fb_${Date.now()}`;
  await storage.insert('feedbacks', {
    id, user_id: userId, type, message: message || '', created_at: new Date().toISOString(),
  });
}

export async function localGetRecentFeedbacks(userId, limit) {
  return storage.find('feedbacks', r => r.user_id === userId)
    .then(rows => rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, limit));
}

export async function localInsertSafetyLog(userId, message, level) {
  const id = `safety_${Date.now()}`;
  await storage.insert('safety_logs', {
    id, user_id: userId,
    log_date: new Date().toISOString().split('T')[0],
    message: (message || '').substring(0, 200),
    level,
    created_at: new Date().toISOString(),
  });
}

export async function localGetActiveUserIds(days) {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceStr = since.toISOString();
  return storage.find('profiles', r => r.last_login && r.last_login >= sinceStr).then(rows => rows.map(r => r.id));
}

export async function localGetDietLogsByDate(userId, date) {
  const rows = await storage.find('diet_logs_v2', r => r.user_id === userId && r.meal_date === date);
  return rows
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map(r => ({
      _id: r.id, id: r.id,
      userId: r.user_id, mealDate: r.meal_date, mealType: r.meal_type,
      foodName: r.food_name, quantity: r.quantity || '',
      calories: Number(r.calories) || 0,
      protein: Number(r.protein) || 0, carbs: Number(r.carbs) || 0,
      fat: Number(r.fat) || 0, notes: r.notes || '',
      sessionId: r.session_id || null, source: r.source || 'manual',
      createdAt: r.created_at,
    }));
}

export async function localCreateDietLogV2(logData) {
  const id = `diet_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const row = {
    id,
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
    created_at: new Date().toISOString(),
  };
  await storage.insert('diet_logs_v2', row);
  return {
    _id: id, id,
    userId: row.user_id, mealDate: row.meal_date, mealType: row.meal_type,
    foodName: row.food_name, quantity: row.quantity,
    calories: Number(row.calories) || 0,
    protein: Number(row.protein) || 0, carbs: Number(row.carbs) || 0,
    fat: Number(row.fat) || 0, notes: row.notes || '',
    sessionId: row.session_id, source: row.source,
    createdAt: row.created_at,
  };
}

export async function localDeleteDietLogV2(logId, userId) {
  const rows = await storage._readTable('diet_logs_v2');
  const kept = rows.filter(r => !(r.id === logId && r.user_id === userId));
  if (kept.length === rows.length) return false;
  await storage._writeTable('diet_logs_v2', kept);
  return true;
}

export async function localGetDietStatsV2(userId, date) {
  const rows = await storage.find('diet_logs_v2', r => r.user_id === userId && r.meal_date === date);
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

export async function localGetDietLogsByDateRange(userId, startDate, endDate) {
  const allRows = await storage._readTable('diet_logs_v2');
  const rows = allRows.filter(r =>
    r.user_id === userId && r.meal_date >= startDate && r.meal_date <= endDate
  );
  return rows
    .sort((a, b) => {
      const dateCmp = b.meal_date.localeCompare(a.meal_date);
      if (dateCmp !== 0) return dateCmp;
      return new Date(b.created_at) - new Date(a.created_at);
    })
    .map(r => ({
      _id: r.id, id: r.id,
      userId: r.user_id, mealDate: r.meal_date, mealType: r.meal_type,
      foodName: r.food_name, quantity: r.quantity || '',
      calories: Number(r.calories) || 0,
      protein: Number(r.protein) || 0, carbs: Number(r.carbs) || 0,
      fat: Number(r.fat) || 0, notes: r.notes || '',
      sessionId: r.session_id || null, source: r.source || 'manual',
      createdAt: r.created_at,
    }));
}
