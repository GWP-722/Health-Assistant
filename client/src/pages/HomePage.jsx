import { useEffect, useRef, useCallback, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  loadSessionMessages, clearMessages,
  addUserMessage, startStreaming, appendToken, setStreamStatus,
  finishStreaming, finishStreamingWithMeta, streamError,
  removeMessage
} from '../store/chatSlice.js';
import { fetchSessions, setCurrentSession } from '../store/sessionsSlice.js';
import { streamChatMessage, streamImageChat } from '../services/chatService.js';
import ChatMessage from '../components/chat/ChatMessage.jsx';
import ChatInput from '../components/chat/ChatInput.jsx';
import WelcomeScreen from '../components/chat/WelcomeScreen.jsx';
import './HomePage.css';

function HomePage() {
  const dispatch = useDispatch();
  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const [prefillInput, setPrefillInput] = useState('');

  const { messages, isLoading, isStreaming, streamStatus } = useSelector((s) => s.chat);
  const { currentId: currentSessionId, list: sessions } = useSelector((s) => s.sessions);
  const { token, isAuthenticated } = useSelector((s) => s.auth);

  const currentSession = sessions.find(s => s._id === currentSessionId);

  useEffect(() => {
    if (isAuthenticated && token) {
      dispatch(fetchSessions(token));
    }
  }, [isAuthenticated, token, dispatch]);

  useEffect(() => {
    if (currentSessionId && token && !currentSessionId.startsWith('temp_')) {
      dispatch(loadSessionMessages({ token, sessionId: currentSessionId }));
    } else if (!currentSessionId || currentSessionId.startsWith('temp_')) {
      dispatch(clearMessages());
    }
  }, [currentSessionId, token, dispatch]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    dispatch(finishStreaming());
  }, [dispatch]);

  const handleSendMessage = useCallback((message, imageData) => {
    const userMsgContent = message?.trim() || '';
    if ((!userMsgContent && !imageData) || isStreaming) return;

    setPrefillInput('');

    dispatch(addUserMessage({
      content: userMsgContent || '📷 发送了一张菜品图片',
      image: imageData?.imageBase64 || null,
    }));

    const controller = new AbortController();
    abortControllerRef.current = controller;

    dispatch(startStreaming());

    const streamFn = imageData ? streamImageChat : streamChatMessage;

    const streamParams = imageData ? {
      message: userMsgContent,
      imageBase64: imageData.imageBase64,
      sessionId: currentSessionId && !currentSessionId.startsWith('temp_') ? currentSessionId : undefined,
      token,
      onStatus: (status) => { dispatch(setStreamStatus(status)); },
      onMeta: (meta) => {
        if (meta.sessionId && (!currentSessionId || currentSessionId.startsWith('temp_'))) {
          dispatch(setCurrentSession(meta.sessionId));
          dispatch(fetchSessions(token));
        }
      },
      onToken: (token) => { dispatch(appendToken(token)); },
      onDone: (ragInfo) => {
        dispatch(finishStreamingWithMeta({ ragInfo }));
        abortControllerRef.current = null;
        if (currentSessionId) { dispatch(fetchSessions(token)); }
      },
      onError: (err) => {
        dispatch(streamError(err.message || '请求失败，请重试'));
        abortControllerRef.current = null;
      },
      abortSignal: controller.signal,
    } : {
      message: userMsgContent,
      sessionId: currentSessionId && !currentSessionId.startsWith('temp_') ? currentSessionId : undefined,
      token,
      onMeta: (meta) => {
        if (meta.sessionId && (!currentSessionId || currentSessionId.startsWith('temp_'))) {
          dispatch(setCurrentSession(meta.sessionId));
          dispatch(fetchSessions(token));
        }
      },
      onToken: (token) => { dispatch(appendToken(token)); },
      onDone: (ragInfo) => {
        dispatch(finishStreamingWithMeta({ ragInfo }));
        abortControllerRef.current = null;
        if (currentSessionId) { dispatch(fetchSessions(token)); }
      },
      onError: (err) => {
        dispatch(streamError(err.message || '请求失败，请重试'));
        abortControllerRef.current = null;
      },
      abortSignal: controller.signal,
    };

    streamFn(streamParams);
  }, [dispatch, currentSessionId, token, isStreaming]);

  const handleRegenerate = useCallback((aiMsgId) => {
    if (isStreaming || messages.length < 2) return;

    // 找到点击的那条 AI 消息，然后向前找最近的一条用户消息
    const aiMsgIndex = messages.findIndex(m => m.id === aiMsgId);
    if (aiMsgIndex === -1) return;

    let userMsg = null;
    for (let i = aiMsgIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        userMsg = messages[i];
        break;
      }
    }
    if (!userMsg) return;

    // 删除被重新生成的 AI 消息及其之后的所有消息
    for (let i = messages.length - 1; i >= aiMsgIndex; i--) {
      dispatch({ type: 'chat/removeLocalMessage', payload: messages[i].id });
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    dispatch(startStreaming());

    streamChatMessage({
      message: userMsg.content,
      sessionId: currentSessionId && !currentSessionId.startsWith('temp_')
        ? currentSessionId : undefined,
      token,
      onMeta: (meta) => {
        if (meta.sessionId && (!currentSessionId || currentSessionId.startsWith('temp_'))) {
          dispatch(setCurrentSession(meta.sessionId));
        }
      },
      onToken: (t) => dispatch(appendToken(t)),
      onDone: (ragInfo) => {
        dispatch(finishStreamingWithMeta({ ragInfo }));
        abortControllerRef.current = null;
        dispatch(fetchSessions(token));
      },
      onError: (err) => {
        dispatch(streamError(err.message || '重新生成失败'));
        abortControllerRef.current = null;
      },
      abortSignal: controller.signal,
    });
  }, [dispatch, messages, currentSessionId, token, isStreaming]);

  const handleQuestionClick = useCallback((text) => {
    handleSendMessage(text);
  }, [handleSendMessage]);

  const handleFollowUp = useCallback((text) => {
    setPrefillInput(text);
  }, []);

  const handleQuote = useCallback((text) => {
    const quoted = text.split('\n').map(line => `> ${line}`).join('\n') + '\n\n';
    setPrefillInput(quoted);
  }, []);

  const handleDeleteMessage = useCallback((msgId) => {
    dispatch(removeMessage({ token, messageId: msgId }));
  }, [dispatch, token]);

  return (
    <div className="home-page">
      {/* 顶部标题栏 */}
      <div className="chat-header">
        <h2 className="chat-header-title">
          {currentSession ? currentSession.title : '新建对话'}
        </h2>
      </div>

      {/* 消息列表 */}
      <div className="chat-messages-container">
        {messages.length === 0 && !isLoading && (
          <WelcomeScreen onQuestionClick={handleQuestionClick} />
        )}

        {messages.map((msg, idx) => (
          <ChatMessage
            key={msg.id}
            message={msg}
            streamStatus={msg.role === 'assistant' && idx === messages.length - 1 && isStreaming ? streamStatus : ''}
            onRegenerate={
              msg.role === 'assistant' && !msg.isStreaming
                ? handleRegenerate : undefined
            }
            onFollowUp={handleFollowUp}
            onQuote={handleQuote}
            onDelete={!msg.isStreaming ? handleDeleteMessage : undefined}
          />
        ))}

        {isLoading && !isStreaming && (
          <div className="chat-loading-row">
            <div className="chat-loading-bubble">
              <div className="chat-loading-dots">
                <span /><span /><span />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 输入区域 */}
      <ChatInput
        onSend={handleSendMessage}
        onStop={stopStreaming}
        disabled={isLoading && !isStreaming}
        isStreaming={isStreaming}
        prefillText={prefillInput}
      />
    </div>
  );
}

export default HomePage;
