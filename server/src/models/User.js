import supabase from '../config/supabase.js';
import {
  localCreateUser,
  localFindOneByUsernameOrEmail,
  localFindByUsername,
  localFindByEmail,
  localFindById,
  localUpdateUser,
  localComparePassword,
} from '../utils/localStorage.js';

const TABLE = 'profiles';

export async function createUser({ username, email, password }) {
  try {
    const { default: bcrypt } = await import('bcryptjs');
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        username: username.toLowerCase(),
        email: email.toLowerCase(),
        password: hashedPassword,
        nickname: username,
      })
      .select('id, username, email, nickname, gender, age, height, weight, health_goal, is_active, created_at')
      .single();

    if (!error) {
      return {
        _id: data.id, id: data.id, username: data.username, email: data.email,
        password: hashedPassword, nickname: data.nickname || data.username,
        gender: data.gender || '', age: data.age, height: data.height, weight: data.weight,
        healthGoal: data.health_goal || '', isActive: data.is_active !== false,
        lastLoginAt: data.last_login, createdAt: data.created_at, updatedAt: data.updated_at,
        _raw: data,
        comparePassword: async function (pwd) {
          const { default: bcrypt } = await import('bcryptjs');
          return bcrypt.compare(pwd, hashedPassword);
        },
      };
    }

    if (error?.code === '23505') {
      throw Object.assign(new Error('该用户名或邮箱已被注册'), { code: 11000 });
    }
  } catch (e) {
    if (e.code === 11000) throw e;
  }

  console.log('💾 [本地存储] 创建用户');
  return localCreateUser({ username, email, password });
}

export async function findOneByUsernameOrEmail(login) {
  try {
    const lower = login.toLowerCase();
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .or(`username.eq.${lower},email.eq.${lower}`)
      .maybeSingle();
    if (!error && data) return wrapUser(data);
  } catch (e) { /* fallback */ }

  return localFindOneByUsernameOrEmail(login);
}

export async function findByUsername(username) {
  try {
    const { data, error } = await supabase.from(TABLE).select('*').eq('username', username.toLowerCase()).maybeSingle();
    if (!error && data) return wrapUser(data);
  } catch (e) { /* fallback */ }
  return localFindByUsername(username);
}

export async function findByEmail(email) {
  try {
    const { data, error } = await supabase.from(TABLE).select('*').eq('email', email.toLowerCase()).maybeSingle();
    if (!error && data) return wrapUser(data);
  } catch (e) { /* fallback */ }
  return localFindByEmail(email);
}

export async function findById(id) {
  try {
    const { data, error } = await supabase.from(TABLE).select('*').eq('id', id).maybeSingle();
    if (!error && data) return wrapUser(data);
  } catch (e) { /* fallback */ }
  return localFindById(id);
}

export async function updateUser(id, fields) {
  try {
    const updateFields = {};
    if (fields.lastLoginAt) updateFields.last_login = fields.lastLoginAt;
    if (fields.isActive !== undefined) updateFields.is_active = fields.isActive;
    if (fields.healthGoal !== undefined) updateFields.health_goal = fields.healthGoal;
    if (fields.nickname !== undefined) updateFields.nickname = fields.nickname;
    if (fields.gender !== undefined) updateFields.gender = fields.gender;
    if (fields.age !== undefined) updateFields.age = fields.age;
    if (fields.height !== undefined) updateFields.height = fields.height;
    if (fields.weight !== undefined) updateFields.weight = fields.weight;

    const { data, error } = await supabase.from(TABLE).update(updateFields).eq('id', id).select('*').maybeSingle();
    if (!error && data) return wrapUser(data);
  } catch (e) { /* fallback */ }
  return localUpdateUser(id, fields);
}

export async function comparePassword(user, plainPassword) {
  try {
    if (user._raw?.password) {
      const { default: bcrypt } = await import('bcryptjs');
      return bcrypt.compare(plainPassword, user.password || user._raw.password);
    }
  } catch (e) { /* fallback */ }
  return localComparePassword(user, plainPassword);
}

function wrapUser(row) {
  return {
    _id: row.id, id: row.id, username: row.username, email: row.email,
    password: row.password, nickname: row.nickname || row.username,
    gender: row.gender || '', age: row.age, height: row.height, weight: row.weight,
    healthGoal: row.health_goal || '', isActive: row.is_active !== false,
    lastLoginAt: row.last_login, createdAt: row.created_at, updatedAt: row.updated_at,
    _raw: row,
    comparePassword: async function (pwd) {
      const { default: bcrypt } = await import('bcryptjs');
      return bcrypt.compare(pwd, row.password);
    },
  };
}

export default { createUser, findOneByUsernameOrEmail, findByUsername, findByEmail, findById, updateUser, comparePassword };
