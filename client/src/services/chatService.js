const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * SSE 流式聊天服务
 *
 * 通过 fetch + ReadableStream 消费 POST /api/chat/stream
 * 逐 token 回调 onToken，完成后回调 onDone，错误回调 onError
 */
export function streamChatMessage({
  message,
  sessionId,
  token,
  onToken,
  onMeta,
  onDone,
  onError,
  abortSignal,
}) {
  const url = `${API_BASE}/chat/stream`;

  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const body = JSON.stringify({ message, sessionId });

  fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: abortSignal,
  })
    .then(async (response) => {
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `请求失败 (${response.status})`);
      }

      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('text/event-stream')) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;

            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === 'meta') {
                onMeta?.(data);
              } else if (data.type === 'token') {
                onToken?.(data.content);
              } else if (data.type === 'done') {
                onDone?.(data.ragInfo);
                return;
              } else if (data.type === 'error') {
                onError?.(new Error(data.content || '流式传输错误'));
                return;
              }
            } catch {
              // 跳过非 JSON 行
            }
          }
        }

        // 处理 buffer 中剩余的
        if (buffer.startsWith('data: ')) {
          try {
            const data = JSON.parse(buffer.slice(6));
            if (data.type === 'done') {
              onDone?.(data.ragInfo);
            } else if (data.type === 'token') {
              onToken?.(data.content);
              onDone?.();
            }
          } catch {
            onDone?.();
          }
        } else {
          onDone?.();
        }
      } else {
        // 非流式回复（正则命中/非AI问题）→解析JSON
        const data = await response.json();
        if (data.success) {
          onMeta?.({ sessionId: data.sessionId, intent: data.intent });
          onToken?.(data.reply);
          onDone?.();
        } else {
          throw new Error(data.message || '请求失败');
        }
      }
    })
    .catch((err) => {
      if (err.name === 'AbortError') return;
      onError?.(err);
    });

  }

/**
 * SSE 流式图文对话服务
 *
 * POST /api/chat-image
 * 发送图片 base64 + 用户文本，后端自动图像识别调度 + 全链路联动回复
 */
export function streamImageChat({
  message,
  imageBase64,
  sessionId,
  token,
  onToken,
  onStatus,
  onMeta,
  onDone,
  onError,
  abortSignal,
}) {
  const url = `${API_BASE}/chat/chat-image`;

  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const body = JSON.stringify({ message, imageBase64, sessionId });

  fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: abortSignal,
  })
    .then(async (response) => {
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `请求失败 (${response.status})`);
      }

      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('text/event-stream')) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;

            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === 'meta') {
                onMeta?.(data);
              } else if (data.type === 'status') {
                onStatus?.(data.content);
              } else if (data.type === 'token') {
                onToken?.(data.content);
              } else if (data.type === 'done') {
                onDone?.(data.ragInfo);
                return;
              } else if (data.type === 'error') {
                onError?.(new Error(data.content || '流式传输错误'));
                return;
              }
            } catch {
              // 跳过非 JSON 行
            }
          }
        }

        if (buffer.startsWith('data: ')) {
          try {
            const data = JSON.parse(buffer.slice(6));
            if (data.type === 'done') {
              onDone?.(data.ragInfo);
            } else if (data.type === 'token') {
              onToken?.(data.content);
              onDone?.();
            } else if (data.type === 'status') {
              onStatus?.(data.content);
              onDone?.();
            }
          } catch {
            onDone?.();
          }
        } else {
          onDone?.();
        }
      } else {
        const data = await response.json();
        if (data.success) {
          onMeta?.({ sessionId: data.sessionId, intent: data.intent });
          onToken?.(data.reply);
          onDone?.();
        } else {
          throw new Error(data.message || '请求失败');
        }
      }
    })
    .catch((err) => {
      if (err.name === 'AbortError') return;
      onError?.(err);
    });
}
