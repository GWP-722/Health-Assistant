import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getHistory, deleteMessage, clearHistory } from '../services/historyService.js';

export const loadSessionMessages = createAsyncThunk(
  'chat/loadSession',
  async ({ token, sessionId }, { rejectWithValue }) => {
    try {
      const data = await getHistory(token, { limit: 100, sessionId });
      return { messages: Array.isArray(data) ? data : (data || []), sessionId };
    } catch (err) {
      return rejectWithValue('加载消息失败');
    }
  }
);

export const removeMessage = createAsyncThunk(
  'chat/removeMessage',
  async ({ token, messageId }, { rejectWithValue }) => {
    try {
      await deleteMessage(token, messageId);
      return messageId;
    } catch (err) {
      return rejectWithValue('删除失败');
    }
  }
);

export const clearSessionMessages = createAsyncThunk(
  'chat/clearSession',
  async ({ token, sessionId }, { rejectWithValue }) => {
    try {
      await clearHistory(token, sessionId);
      return true;
    } catch (err) {
      return rejectWithValue('清空失败');
    }
  }
);

const initialState = {
  messages: [],
  isLoading: false,
  isStreaming: false,
  streamingMessageId: null,
  streamStatus: '',
  error: null,
  abortController: null,
};

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    clearMessages(state) {
      state.messages = [];
      state.error = null;
      state.isStreaming = false;
      state.streamingMessageId = null;
    },

    addUserMessage(state, action) {
      state.messages.push({
        id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        role: 'user',
        content: action.payload.content,
        image: action.payload.image || null,
        timestamp: Date.now(),
      });
    },

    startStreaming(state, action) {
      const aiMsg = {
        id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        isStreaming: true,
      };
      state.messages.push(aiMsg);
      state.isStreaming = true;
      state.streamingMessageId = aiMsg.id;
      state.isLoading = false;
      state.error = null;
    },

    appendToken(state, action) {
      state.isStreaming = true;
      state.streamStatus = '';
      const msg = state.messages.find(m => m.id === state.streamingMessageId);
      if (msg) msg.content += action.payload;
    },

    setStreamStatus(state, action) {
      state.streamStatus = action.payload;
    },

    finishStreaming(state) {
      state.isStreaming = false;
      state.streamStatus = '';
      const msg = state.messages.find(m => m.id === state.streamingMessageId);
      if (msg) {
        delete msg.isStreaming;
      }
      state.streamingMessageId = null;
    },

    finishStreamingWithMeta(state, action) {
      state.isStreaming = false;
      state.streamStatus = '';
      const msg = state.messages.find(m => m.id === state.streamingMessageId);
      if (msg) {
        delete msg.isStreaming;
        if (action.payload?.ragInfo) {
          msg.ragInfo = action.payload.ragInfo;
        }
      }
      state.streamingMessageId = null;
    },

    streamError(state, action) {
      state.isStreaming = false;
      state.streamStatus = '';
      state.error = action.payload;
      state.streamingMessageId = null;
    },

    setLoading(state, action) {
      state.isLoading = action.payload;
    },

    setError(state, action) {
      state.error = action.payload;
    },

    removeLocalMessage(state, action) {
      state.messages = state.messages.filter(m => m.id !== action.payload);
    },

    setAbortController(state, action) {
      state.abortController = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadSessionMessages.pending, (s) => {
        s.isLoading = true;
        s.error = null;
      })
      .addCase(loadSessionMessages.fulfilled, (s, a) => {
        if (s.isStreaming) {
          s.isLoading = false;
          return;
        }
        s.isLoading = false;
        s.messages = a.payload?.messages || [];
        s.isStreaming = false;
      })
      .addCase(loadSessionMessages.rejected, (s, a) => {
        s.isLoading = false;
        s.error = a.payload;
      })

      .addCase(removeMessage.fulfilled, (s, a) => {
        s.messages = (s.messages || []).filter(m => m.id !== a.payload);
      })

      .addCase(clearSessionMessages.fulfilled, (s) => {
        s.messages = [];
      });
  },
});

export const {
  clearMessages,
  addUserMessage,
  startStreaming,
  appendToken,
  setStreamStatus,
  finishStreaming,
  finishStreamingWithMeta,
  streamError,
  setLoading,
  setError,
  removeLocalMessage,
  setAbortController,
} = chatSlice.actions;

export default chatSlice.reducer;
