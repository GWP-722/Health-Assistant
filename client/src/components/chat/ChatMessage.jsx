import { memo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, Copy, RefreshCw, ThumbsUp, ThumbsDown, Quote, Trash2, AlertTriangle, CheckCircle, ShieldAlert } from 'lucide-react';
import './ChatMessage.css';

function getRiskConfig(level) {
  switch (level) {
    case 'danger':
      return { label: '高风险', className: 'tag--danger', Icon: ShieldAlert };
    case 'warning':
      return { label: '需注意', className: 'tag--warning', Icon: AlertTriangle };
    case 'safe':
    default:
      return { label: '安全', className: 'tag--safe', Icon: CheckCircle };
  }
}

function stripRiskLevel(text) {
  return text.replace(/\[risk_level:\s*(?:safe|warning|danger)\]\s*(?:\([^)]*\))?\s*/gi, '').trim();
}

function formatTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;

  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return `今天 ${h}:${m}`;

  const M = date.getMonth() + 1;
  const d = date.getDate();
  return `${M}/${d} ${h}:${m}`;
}

const ChatMessage = memo(function ChatMessage({
  message,
  streamStatus,
  onCopy,
  onRegenerate,
  onFeedback,
  onFollowUp,
  onQuote,
  onDelete,
}) {
  const { id: msgId, role, content, timestamp, isStreaming, ragInfo, image, imageUrl, hasImage, has_image } = message;
  const hasImageFlag = !!(image || imageUrl || hasImage || has_image);
  const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
  const displayImageUrl = imageUrl
    ? (API_BASE.startsWith('http') ? API_BASE.replace(/\/api\/?$/, '') : '') + imageUrl
    : null;
  const [showSources, setShowSources] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedbackState, setFeedbackState] = useState(null);
  const [imageError, setImageError] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isUser = role === 'user';
  const isAI = role === 'assistant' || role === 'ai';
  const riskConfig = ragInfo?.riskLevel ? getRiskConfig(ragInfo.riskLevel) : null;
  const hasSources = (ragInfo?.sources?.length > 0) || (ragInfo?.ragSources?.items?.length > 0);
  const allSources = ragInfo?.ragSources?.items || ragInfo?.sources || [];
  const isBlocked = ragInfo?.safetyBlocked;
  const displayContent = isAI && !isStreaming ? stripRiskLevel(content || '') : (content || '');

  function handleCopy() {
    if (!content) return;
    navigator.clipboard.writeText(content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
    onCopy?.();
  }

  function handleFeedback(type) {
    if (feedbackState === type) {
      setFeedbackState(null);
      onFeedback?.(null);
    } else {
      setFeedbackState(type);
      onFeedback?.(type);
    }
  }

  function handleRegenerate() {
    onRegenerate?.(msgId);
  }

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete?.(msgId);
    } catch {
      // error handled by parent
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  }

  return (
    <div className={`chat-message ${isUser ? 'chat-message--user' : 'chat-message--ai'}`}>
      {isAI && (
        <div className="chat-message__avatar">
          <div className="avatar-icon avatar-icon--ai">
            <Bot size={20} />
          </div>
        </div>
      )}

      <div className="chat-message__body">
        <div className={`chat-message__bubble ${isUser ? 'bubble--user' : 'bubble--ai'} ${isBlocked ? 'bubble--blocked' : ''}`}>
          {isUser && hasImageFlag && (
            <div className="chat-message__image">
              {image && !imageError ? (
                <img src={image} alt="用户菜品图片" onError={() => setImageError(true)} />
              ) : displayImageUrl && !imageError ? (
                <img src={displayImageUrl} alt="用户菜品图片" onError={() => setImageError(true)} />
              ) : (
                <div className="chat-message__image-placeholder">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                  <span>图片消息</span>
                </div>
              )}
            </div>
          )}

          {isAI && streamStatus && (
            <div className="chat-message__status-bar">
              <span className="status-bar-dot" />
              <span className="status-bar-text">{streamStatus}</span>
            </div>
          )}

          <div className="chat-message__markdown">
            {isUser ? (
              <span>{content}</span>
            ) : (
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {displayContent}
              </ReactMarkdown>
            )}
          </div>
          {isStreaming && !content && !streamStatus && <span className="streaming-cursor">▍</span>}
        </div>

        {isAI && riskConfig && (
          <div className="chat-message__risk">
            <span className={`risk-tag ${riskConfig.className}`} title={ragInfo?.securityWarnings?.join('\n') || ''}>
              <riskConfig.Icon size={14} /> 风险等级：{riskConfig.label}
            </span>
            {hasSources && (
              <button
                className="sources-toggle"
                onClick={() => setShowSources(!showSources)}
              >
                📚 知识来源 ({allSources.length})
                <span className={`sources-arrow ${showSources ? 'open' : ''}`}>▾</span>
              </button>
            )}
          </div>
        )}

        {isAI && showSources && hasSources && (
          <div className="chat-message__sources">
            <div className="sources-title">引用知识库：</div>
            <ul className="sources-list">
              {allSources.map((src, i) => (
                <li key={i} className="source-item">
                  <span className="source-type">{typeof src === 'string' ? src : `${src.type}/${src.id}`}</span>
                  {typeof src === 'object' && src.score !== undefined && (
                    <span className="source-score">{(src.score * 100).toFixed(0)}%</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="chat-message__footer">
          {timestamp && <span className="chat-message__time">{formatTime(timestamp)}</span>}

          {!isStreaming && (
            <div className="chat-message__actions">
              <button className="action-btn" onClick={handleCopy} title="复制">
                {copied ? <span className="action-copied">已复制</span> : <Copy size={14} />}
              </button>

              {isAI && onRegenerate && (
                <button className="action-btn" onClick={handleRegenerate} title="重新回答此条">
                  <RefreshCw size={14} />
                </button>
              )}

              {isAI && onFollowUp && (
                <button className="action-btn" onClick={() => onQuote(content)} title="引用">
                  <Quote size={14} />
                </button>
              )}

              {isAI && onFeedback && (
                <>
                  <button
                    className={`action-btn ${feedbackState === 'up' ? 'action-btn--active' : ''}`}
                    onClick={() => handleFeedback('up')}
                    title="有帮助"
                  >
                    <ThumbsUp size={13} />
                  </button>
                  <button
                    className={`action-btn ${feedbackState === 'down' ? 'action-btn--active' : ''}`}
                    onClick={() => handleFeedback('down')}
                    title="没帮助"
                  >
                    <ThumbsDown size={13} />
                  </button>
                </>
              )}

              {onDelete && (
                <button
                  className={`action-btn action-btn--delete ${showDeleteConfirm ? 'action-btn--delete-active' : ''}`}
                  onClick={() => setShowDeleteConfirm(true)}
                  title="删除消息"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        {showDeleteConfirm && (
          <div className="chat-message__delete-overlay" onClick={() => setShowDeleteConfirm(false)}>
            <div className="delete-confirm-dialog" onClick={(e) => e.stopPropagation()}>
              <p>确定删除这条消息吗？</p>
              <div className="delete-confirm-actions">
                <button
                  className="delete-confirm-btn delete-confirm-btn--cancel"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={deleting}
                >
                  取消
                </button>
                <button
                  className="delete-confirm-btn delete-confirm-btn--confirm"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? '删除中...' : '删除'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {isUser && (
        <div className="chat-message__avatar">
          <div className="avatar-icon avatar-icon--user">
            <User size={20} />
          </div>
        </div>
      )}
    </div>
  );
});

export default ChatMessage;