import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createSpeechEventSource,
  fetchHealth,
  startSpeechRecognition,
  stopSpeechRecognition,
} from '../services/api';

export const APP_STATUS = {
  READY: 'Ready',
  LISTENING: 'Listening',
  PROCESSING: 'Processing speech',
  COMPLETED: 'Translation completed',
  MIC_DENIED: 'Microphone permission denied',
  RECOGNITION_FAILED: 'Recognition failed',
  DISCONNECTED: 'Backend disconnected',
};

export function useSpeechTranslator() {
  const [backendConnected, setBackendConnected] = useState(false);
  const [status, setStatus] = useState(APP_STATUS.READY);
  const [isListening, setIsListening] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [engine, setEngine] = useState('auto');
  const [translation, setTranslation] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const eventSourceRef = useRef(null);

  const checkBackend = useCallback(async () => {
    try {
      await fetchHealth();
      setBackendConnected(true);
      setStatus((prev) => (prev === APP_STATUS.DISCONNECTED ? APP_STATUS.READY : prev));
      return true;
    } catch {
      setBackendConnected(false);
      setIsListening(false);
      setStatus(APP_STATUS.DISCONNECTED);
      return false;
    }
  }, []);

  useEffect(() => {
    checkBackend();
    const healthTimer = setInterval(checkBackend, 15000);
    return () => clearInterval(healthTimer);
  }, [checkBackend]);

  useEffect(() => {
    const es = createSpeechEventSource();
    eventSourceRef.current = es;

    es.onopen = () => {
      setBackendConnected(true);
      setStatus((prev) => (prev === APP_STATUS.DISCONNECTED ? APP_STATUS.READY : prev));
    };

    es.addEventListener('status', (event) => {
      try {
        const data = JSON.parse(event.data);
        setBackendConnected(true);
        setIsListening(Boolean(data.isListening));
        if (data.status === 'calibrating' || data.status === 'listening') {
          setStatus(APP_STATUS.LISTENING);
          setErrorMessage('');
        } else if (data.status === 'processing') {
          setStatus(APP_STATUS.PROCESSING);
        } else if (data.status === 'ready') {
          setStatus((prev) => {
            if (
              prev === APP_STATUS.COMPLETED ||
              prev === APP_STATUS.MIC_DENIED ||
              prev === APP_STATUS.RECOGNITION_FAILED
            ) {
              return prev;
            }
            return APP_STATUS.READY;
          });
        }
      } catch {
        // Ignore malformed SSE frame
      }
    });

    es.addEventListener('transcript', (event) => {
      try {
        const data = JSON.parse(event.data);
        setTranslation(data.translation || null);
        setErrorMessage('');
        setStatus(APP_STATUS.COMPLETED);
      } catch {
        // Ignore malformed SSE frame
      }
    });

    es.addEventListener('speech_error', (event) => {
      try {
        const data = JSON.parse(event.data);
        setErrorMessage(data.message || 'Speech recognition failed.');
        if (data.code === 'MIC_PERMISSION_DENIED') {
          setStatus(APP_STATUS.MIC_DENIED);
          setIsListening(false);
        } else if (data.code === 'MIC_UNAVAILABLE' || data.code === 'ENGINE_UNAVAILABLE') {
          setStatus(APP_STATUS.RECOGNITION_FAILED);
          setIsListening(false);
        } else {
          setStatus(APP_STATUS.RECOGNITION_FAILED);
        }
      } catch {
        setStatus(APP_STATUS.RECOGNITION_FAILED);
      }
    });

    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        setBackendConnected(false);
        setIsListening(false);
        setStatus(APP_STATUS.DISCONNECTED);
      }
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, []);

  const handleStartListening = useCallback(async () => {
    if (isStarting || isListening) return;
    setIsStarting(true);
    setErrorMessage('');

    try {
      await startSpeechRecognition(engine);
      setIsListening(true);
      setStatus(APP_STATUS.LISTENING);
    } catch (err) {
      setErrorMessage(err.message || 'Could not start speech recognition.');
      setIsListening(false);
      setStatus(
        err.message?.toLowerCase().includes('fetch')
          ? APP_STATUS.DISCONNECTED
          : APP_STATUS.RECOGNITION_FAILED
      );
    } finally {
      setIsStarting(false);
    }
  }, [engine, isListening, isStarting]);

  const handleStopListening = useCallback(async () => {
    if (isStopping) return;
    setIsStopping(true);

    try {
      await stopSpeechRecognition();
      setIsListening(false);
      setStatus((prev) =>
        prev === APP_STATUS.COMPLETED ? APP_STATUS.COMPLETED : APP_STATUS.READY
      );
    } catch (err) {
      setIsListening(false);
      setErrorMessage(err.message || 'Failed to stop listening cleanly.');
      setStatus(APP_STATUS.RECOGNITION_FAILED);
    } finally {
      setIsStopping(false);
    }
  }, [isStopping]);

  const handleClear = useCallback(() => {
    setTranslation(null);
    setErrorMessage('');
    setStatus(
      !backendConnected
        ? APP_STATUS.DISCONNECTED
        : isListening
          ? APP_STATUS.LISTENING
          : APP_STATUS.READY
    );
  }, [backendConnected, isListening]);

  return {
    backendConnected,
    status,
    isListening,
    isStarting,
    isStopping,
    engine,
    setEngine,
    translation,
    errorMessage,
    handleStartListening,
    handleStopListening,
    handleClear,
  };
}
