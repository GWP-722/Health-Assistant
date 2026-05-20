import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { login, register, getCurrentUser } from '../services/authService.js';

/**
 * 用户认证 Redux Slice
 * 管理登录状态、用户信息、Token 持久化
 */

// ─── Token 持久化工具函数 ──────────────────────────
// Token 存储在 localStorage，刷新页面后仍然有效
const TOKEN_KEY = 'health_diet_token';
const USER_KEY = 'health_diet_user';

function saveAuth(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function loadAuth() {
  const token = localStorage.getItem(TOKEN_KEY);
  const userStr = localStorage.getItem(USER_KEY);
  const user = userStr ? JSON.parse(userStr) : null;
  return { token, user };
}

function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// ─── 初始状态（从 localStorage 恢复登录态） ────────
const saved = loadAuth();

const initialState = {
  token: saved.token || null,
  user: saved.user || null,
  isAuthenticated: !!saved.token,
  isLoading: false,
  error: null,
};

// ─── 异步 Thunk：登录 ────────────────────────────
export const loginUser = createAsyncThunk(
  'auth/login',
  async ({ username, password }, { rejectWithValue }) => {
    try {
      const data = await login(username, password);
      saveAuth(data.token, data.user);
      return data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || '登录失败，请稍后重试'
      );
    }
  }
);

// ─── 异步 Thunk：注册 ────────────────────────────
export const registerUser = createAsyncThunk(
  'auth/register',
  async ({ username, email, password }, { rejectWithValue }) => {
    try {
      const data = await register(username, email, password);
      saveAuth(data.token, data.user);
      return data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || '注册失败，请稍后重试'
      );
    }
  }
);

// ─── 异步 Thunk：刷新用户信息 ─────────────────────
export const refreshUserInfo = createAsyncThunk(
  'auth/refresh',
  async (_, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      if (!token) throw new Error('未登录');
      const userData = await getCurrentUser(token);
      return userData;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || '获取用户信息失败'
      );
    }
  }
);

// ─── Slice 定义 ────────────────────────────────────
const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    // 退出登录：清除状态和本地存储
    logout: (state) => {
      state.token = null;
      state.user = null;
      state.isAuthenticated = false;
      state.error = null;
      clearAuth();
    },
    // 清除错误信息
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    // ─── 登录 ───
    builder
      .addCase(loginUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.token = action.payload.token;
        state.user = action.payload.user;
        state.isAuthenticated = true;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload || '登录失败';
      });

    // ─── 注册 ───
    builder
      .addCase(registerUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.token = action.payload.token;
        state.user = action.payload.user;
        state.isAuthenticated = true;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload || '注册失败';
      });

    // ─── 刷新用户信息 ───
    builder
      .addCase(refreshUserInfo.fulfilled, (state, action) => {
        state.user = action.payload;
        localStorage.setItem(USER_KEY, JSON.stringify(action.payload));
      })
      .addCase(refreshUserInfo.rejected, (state) => {
        // 刷新失败可能意味着 Token 失效，执行退出
        state.token = null;
        state.user = null;
        state.isAuthenticated = false;
        clearAuth();
      });
  },
});

export const { logout, clearError } = authSlice.actions;
export default authSlice.reducer;
