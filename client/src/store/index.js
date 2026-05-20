import { configureStore } from '@reduxjs/toolkit';
import chatReducer from './chatSlice.js';
import authReducer from './authSlice.js';
import sessionsReducer from './sessionsSlice.js';

const store = configureStore({
  reducer: {
    chat: chatReducer,
    auth: authReducer,
    sessions: sessionsReducer,
  }
});

export default store;
