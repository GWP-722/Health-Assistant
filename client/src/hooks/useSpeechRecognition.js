import { useState, useRef, useCallback, useEffect } from 'react';

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function useSpeechRecognition({ language = 'zh-CN', onResult, onError } = {}) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState(null);
  const [permissionState, setPermissionState] = useState('prompt');

  const recognitionRef = useRef(null);
  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);
  const resultRef = useRef('');
  const sessionRef = useRef(0);

  onResultRef.current = onResult;
  onErrorRef.current = onError;

  const isSupported = Boolean(SpeechRecognition);

  const checkPermission = useCallback(async () => {
    if (!isSupported) {
      setPermissionState('unsupported');
      return;
    }
    try {
      if (navigator.permissions) {
        const status = await navigator.permissions.query({ name: 'microphone' });
        setPermissionState(status.state);
        status.onchange = () => setPermissionState(status.state);
      }
    } catch {
      setPermissionState('prompt');
    }
  }, [isSupported]);

  useEffect(() => { checkPermission(); }, [checkPermission]);

  const createRecognition = useCallback(() => {
    const sid = sessionRef.current;
    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
      resultRef.current = '';
    };

    recognition.onresult = (event) => {
      if (sessionRef.current !== sid) return;
      let interim = '';
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += text;
        } else {
          interim += text;
        }
      }
      if (final) {
        resultRef.current += final;
      }
      setTranscript(resultRef.current);
      setInterimTranscript(interim);
    };

    recognition.onerror = (event) => {
      if (sessionRef.current !== sid) return;
      const errorMap = {
        'not-allowed': '麦克风权限被拒绝，请在浏览器设置中允许麦克风权限',
        'no-speech': '未识别到有效语音内容，请靠近麦克风重试',
        'audio-capture': '未检测到麦克风设备',
        'network': '网络连接异常，语音识别不可用',
        'aborted': '',
      };
      const msg = errorMap[event.error] || `语音识别异常: ${event.error}`;
      if (msg) {
        setError(msg);
        onErrorRef.current?.(msg);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      if (sessionRef.current !== sid) return;
      setIsListening(false);
      setInterimTranscript('');
      if (resultRef.current) {
        onResultRef.current?.(resultRef.current);
      }
    };

    return recognition;
  }, [language]);

  const start = useCallback(async () => {
    if (!isSupported || isListening) return;

    sessionRef.current++;
    resultRef.current = '';
    setTranscript('');
    setInterimTranscript('');
    setError(null);

    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setPermissionState('granted');

      recognitionRef.current = createRecognition();
      recognitionRef.current.start();
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setPermissionState('denied');
        const msg = '麦克风权限被拒绝，请在浏览器设置中允许后重试';
        setError(msg);
        onErrorRef.current?.(msg);
      } else {
        const msg = '无法访问麦克风：' + (err.message || '未知错误');
        setError(msg);
        onErrorRef.current?.(msg);
      }
    }
  }, [isSupported, isListening, createRecognition]);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    sessionRef.current++;
    resultRef.current = '';
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
      setIsListening(false);
      setTranscript('');
      setInterimTranscript('');
      setError(null);
    }
  }, []);

  useEffect(() => {
    return () => {
      sessionRef.current++;
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    permissionState,
    error,
    transcript,
    interimTranscript,
    start,
    stop,
    cancel,
  };
}
