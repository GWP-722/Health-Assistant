import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Square, Camera, X, Image } from 'lucide-react';
import VoiceInputButton from './VoiceInputButton.jsx';
import './ChatInput.css';

const STORAGE_KEY = 'chat_input_draft';

const DIET_PLACEHOLDERS = [
  '推荐一份减脂午餐食谱',
  '我最近想增肌，蛋白质应该怎么补充？',
  '帮我分析一下一天吃多少热量合适',
  '早餐吃什么比较健康又有营养？',
  '糖尿病患者的饮食需要注意什么？',
  '今天想吃得清淡一些，有什么推荐？',
  '减脂期间晚餐应该怎么吃？',
  '适合高血压人群的一日三餐搭配',
  '健身前后吃什么比较好？',
  '儿童挑食怎么办？有什么营养建议？',
];

function loadDraft() {
  try { return sessionStorage.getItem(STORAGE_KEY) || ''; }
  catch { return ''; }
}

function saveDraft(text) {
  try { text.trim() ? sessionStorage.setItem(STORAGE_KEY, text) : sessionStorage.removeItem(STORAGE_KEY); }
  catch { /* ignore */ }
}

function ChatInput({ onSend, onStop, disabled = false, isStreaming = false, prefillText = '' }) {
  const [inputValue, setInputValue] = useState(() => loadDraft());
  const [placeholder, setPlaceholder] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const textareaRef = useRef(null);
  const prefillRef = useRef(prefillText);
  const fileInputRef = useRef(null);

  const [imageBase64, setImageBase64] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState(null);

  useEffect(() => {
    const idx = Math.floor(Math.random() * DIET_PLACEHOLDERS.length);
    setPlaceholder(DIET_PLACEHOLDERS[idx]);
  }, []);

  useEffect(() => {
    if (!disabled && !isStreaming && textareaRef.current) textareaRef.current.focus();
  }, [disabled, isStreaming]);

  useEffect(() => {
    if (prefillText && prefillText !== prefillRef.current) {
      prefillRef.current = prefillText;
      setInputValue(prefillText);
      saveDraft(prefillText);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.setSelectionRange(textareaRef.current.value.length, textareaRef.current.value.length);
        }
      }, 50);
    }
  }, [prefillText, disabled, isStreaming]);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
  }, []);

  useEffect(() => { adjustHeight(); }, [inputValue, interimTranscript, adjustHeight]);

  const clearImage = () => {
    setImageBase64(null);
    setImagePreviewUrl(null);
  };

  const handleImageSelect = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      setImageBase64(e.target.result);
      setImagePreviewUrl(URL.createObjectURL(file));
    };
    reader.readAsDataURL(file);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTranscript = useCallback((text) => {
    setIsListening(false);
    setInterimTranscript('');
    setInputValue(prev => {
      const newVal = prev.trim() ? prev + ' ' + text : text;
      saveDraft(newVal);
      return newVal;
    });
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(textareaRef.current.value.length, textareaRef.current.value.length);
      }
    }, 50);
  }, []);

  const handleSend = () => {
    let text = inputValue;
    if (isListening && interimTranscript) {
      text = text.trim() ? text + ' ' + interimTranscript : interimTranscript;
      setIsListening(false);
      setInterimTranscript('');
    }
    const trimmed = text.trim();
    if ((!trimmed && !imageBase64) || disabled || isStreaming) return;

    onSend(trimmed, imageBase64 ? { imageBase64 } : null);

    setInputValue('');
    saveDraft('');
    clearImage();
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    if (isListening) {
      setIsListening(false);
      setInterimTranscript('');
    }
    setInputValue(val);
    saveDraft(val);
  };

  return (
    <div className="chat-input-container">
      {imageBase64 && (
        <div className="chat-image-preview-bar">
          <div className="chat-image-preview-thumb">
            <img src={imagePreviewUrl || imageBase64} alt="预览" />
            <button className="chat-image-remove-btn" onClick={clearImage} title="移除图片">
              <X size={14} />
            </button>
          </div>
          <div className="chat-image-preview-info">
            <span className="chat-image-recog-done">
              <Image size={12} /> 图片已附加
            </span>
            <span className="chat-image-engine">发送后自动识别</span>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleImageSelect(file);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
      />

      <div className="chat-input-wrapper">
        <button
          className="chat-input-camera-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isStreaming}
          title={imageBase64 ? '更换图片' : '拍照识别食物'}
        >
          <Camera size={18} />
        </button>

        <VoiceInputButton
          onTranscript={handleTranscript}
          onInterimTranscript={setInterimTranscript}
          onListeningChange={setIsListening}
          disabled={disabled || isStreaming}
          isStreaming={isStreaming}
        />

        <textarea
          ref={textareaRef}
          className={`chat-input-textarea${isListening ? ' is-listening' : ''}`}
          placeholder={
            isListening ? '正在聆听…' :
            imageBase64 ? '输入你想问的问题（可选），如"这个菜适合减脂吃吗"...' :
            `输入你的饮食问题，如「${placeholder}」`
          }
          value={isListening ? (inputValue + (interimTranscript ? ' ' + interimTranscript : '')) : inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          readOnly={isListening}
          rows={1}
        />

        {isStreaming ? (
          <button className="chat-input-stop-btn" onClick={onStop} title="停止生成">
            <Square size={16} />
          </button>
        ) : (
          <button
            className="chat-input-send-btn"
            onClick={handleSend}
            disabled={disabled || (!inputValue.trim() && !imageBase64)}
            title="发送消息 (Enter)"
          >
            <Send size={17} />
          </button>
        )}
      </div>

      <p className="chat-input-hint">
        {isListening ? '正在聆听… 点击麦克风按钮停止' : imageBase64 ? '已附加图片 · ' : ''}{isListening ? '' : `Enter 发送 · Shift + Enter 换行`}
      </p>
    </div>
  );
}

export default ChatInput;