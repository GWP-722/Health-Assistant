import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getSessions, createSession, updateSession, deleteSession } from '../services/sessionService.js';

const CURRENT_SESSION_KEY = 'health_diet_current_session';

function loadCurrentSessionId() {
  try {
    return localStorage.getItem(CURRENT_SESSION_KEY) || null;
  } catch { return null; }
}

function saveCurrentSessionId(id) {
  try {
    if (id) localStorage.setItem(CURRENT_SESSION_KEY, id);
    else localStorage.removeItem(CURRENT_SESSION_KEY);
  } catch {}
}

export const fetchSessions = createAsyncThunk(
  'sessions/fetch',
  async (token, { rejectWithValue }) => {
    try {
      return await getSessions(token);
    } catch (err) {
      return rejectWithValue('获取会话失败');
    }
  }
);

export const addSession = createAsyncThunk(
  'sessions/add',
  async ({ token, title }, { rejectWithValue }) => {
    try {
      return await createSession(token, title);
    } catch (err) {
      return rejectWithValue('创建会话失败');
    }
  }
);

export const editSession = createAsyncThunk(
  'sessions/edit',
  async ({ token, sessionId, data }, { rejectWithValue }) => {
    try {
      return await updateSession(token, sessionId, data);
    } catch (err) {
      return rejectWithValue('更新会话失败');
    }
  }
);

export const removeSession = createAsyncThunk(
  'sessions/remove',
  async ({ token, sessionId }, { rejectWithValue }) => {
    try {
      await deleteSession(token, sessionId);
      return sessionId;
    } catch (err) {
      return rejectWithValue('删除会话失败');
    }
  }
);

const sessionsSlice = createSlice({
  name: 'sessions',
  initialState: {
    list: [],
    currentId: loadCurrentSessionId(),
    isLoading: false,
    error: null,
  },
  reducers: {
    setCurrentSession: (state, action) => {
      state.currentId = action.payload;
      saveCurrentSessionId(action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSessions.pending, (s) => { s.isLoading = true; })
      .addCase(fetchSessions.fulfilled, (s, a) => {
        s.isLoading = false;
        s.list = a.payload;
        if (s.currentId && !a.payload.find(item => item._id === s.currentId)) {
          s.currentId = a.payload.length > 0 ? a.payload[0]._id : null;
          saveCurrentSessionId(s.currentId);
        }
        if (!s.currentId && a.payload.length > 0) {
          const sorted = [...a.payload].sort((x, y) => new Date(y.updated_at || 0) - new Date(x.updated_at || 0));
          s.currentId = sorted[0]._id;
          saveCurrentSessionId(sorted[0]._id);
        }
      })
      .addCase(fetchSessions.rejected, (s, a) => { s.isLoading = false; s.error = a.payload; })

      .addCase(addSession.fulfilled, (s, a) => {
        s.list.unshift(a.payload);
        s.currentId = a.payload._id;
        saveCurrentSessionId(a.payload._id);
      })

      .addCase(editSession.fulfilled, (s, a) => {
        const idx = s.list.findIndex(item => item._id === a.payload._id);
        if (idx !== -1) s.list[idx] = a.payload;
      })

      .addCase(removeSession.fulfilled, (s, a) => {
        s.list = s.list.filter(item => item._id !== a.payload);
        if (s.currentId === a.payload) {
          s.currentId = s.list.length > 0 ? s.list[0]._id : null;
          saveCurrentSessionId(s.currentId);
        }
      });
  },
});

export const { setCurrentSession } = sessionsSlice.actions;
export default sessionsSlice.reducer;
