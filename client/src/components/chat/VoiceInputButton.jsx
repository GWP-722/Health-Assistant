import { useCallback, useEffect } from 'react';
import { Mic, MicOff } from 'lucide-react';
import useSpeechRecognition from '../../hooks/useSpeechRecognition.js';
import { toast } from '../../utils/toast.js';
import './VoiceInputButton.css';

export default function VoiceInputButton({ onTranscript, onInterimTranscript, onListeningChange, disabled, isStreaming }) {
  const handleResult = useCallback((text) => {
    onTranscript?.(text.trim());
  }, [onTranscript]);

  const handleError = useCallback((msg) => {
    toast.error(msg, 4000);
  }, []);

  const {
    isSupported,
    isListening,
    interimTranscript,
    permissionState,
    start,
    stop,
  } = useSpeechRecognition({
    language: 'zh-CN',
    onResult: handleResult,
    onError: handleError,
  });

  useEffect(() => {
    onListeningChange?.(isListening);
  }, [isListening, onListeningChange]);

  useEffect(() => {
    onInterimTranscript?.(interimTranscript);
  }, [interimTranscript, onInterimTranscript]);

  const handleClick = useCallback(() => {
    if (isListening) {
      stop();
      return;
    }
    if (permissionState === 'denied') {
      toast.error('麦克风权限被拒绝，请在浏览器设置中允许后重试', 4000);
      return;
    }
    start();
  }, [isListening, permissionState, start, stop]);

  if (!isSupported) return null;

  return (
    <button
      className={`voice-input-btn${isListening ? ' is-listening' : ''}`}
      onClick={handleClick}
      disabled={disabled || isStreaming}
      title={isListening ? '点击停止录音' : '语音输入'}
    >
      <div className="voice-input-pulse" />
      {isListening ? <MicOff size={17} /> : <Mic size={17} />}
    </button>
  );
}
