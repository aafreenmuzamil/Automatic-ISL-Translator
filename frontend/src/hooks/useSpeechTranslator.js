import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createSpeechEventSource,
  fetchHealth,
  startSpeechRecognition,
  stopSpeechRecognition,
  translateText,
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

function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function appendSegment(existing, nextSegment) {
  const cleanNext = nextSegment.trim();
  if (!cleanNext) return existing;
  if (!existing) return cleanNext;
  return `${existing} ${cleanNext}`;
}

export function useSpeechTranslator() {
  const [backendConnected, setBackendConnected] = useState(false);
  const [status, setStatus] = useState(APP_STATUS.READY);
  const [isListening, setIsListening] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [engine, setEngine] = useState('auto');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [translation, setTranslation] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const eventSourceRef = useRef(null);
  const recognitionRef = useRef(null);
  const manualStopRef = useRef(false);
  const usingWebSpeechRef = useRef(false);
  const finalTranscriptRef = useRef('');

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
      if (usingWebSpeechRef.current) return;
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
      if (usingWebSpeechRef.current) return;
      try {
        const data = JSON.parse(event.data);
        if (data.text) {
          finalTranscriptRef.current = appendSegment(finalTranscriptRef.current, data.text);
          setFinalTranscript(finalTranscriptRef.current);
          setInterimTranscript('');
        }
        setTranslation(data.translation || null);
        setErrorMessage('');
        setStatus(APP_STATUS.COMPLETED);
      } catch {
        // Ignore malformed SSE frame
      }
    });

    es.addEventListener('speech_error', (event) => {
      if (usingWebSpeechRef.current) return;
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

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const translateFinalPhrase = useCallback(async (phraseText) => {
    const trimmed = phraseText.trim();
    if (!trimmed) return;

    try {
      const res = await translateText(trimmed);
      setTranslation(res.data || null);
      setStatus(APP_STATUS.COMPLETED);
    } catch (err) {
      setErrorMessage(err.message || 'Translation request failed.');
      setStatus(
        err.message?.toLowerCase().includes('fetch')
          ? APP_STATUS.DISCONNECTED
          : APP_STATUS.RECOGNITION_FAILED
      );
    }
  }, []);

  const handleStartListening = useCallback(async () => {
    if (isStarting || isListening) return;
    setIsStarting(true);
    setErrorMessage('');
    manualStopRef.current = false;

    const SpeechRecognitionCtor = getSpeechRecognitionConstructor();

    if (SpeechRecognitionCtor) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stale instance cleanup
        }
        recognitionRef.current = null;
      }

      usingWebSpeechRef.current = true;
      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-IN';
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setIsStarting(false);
        setStatus(APP_STATUS.LISTENING);
      };

      recognition.onresult = (event) => {
        let interimBuffer = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const textChunk = result[0]?.transcript || '';

          if (result.isFinal) {
            const cleanFinal = textChunk.trim();
            if (cleanFinal) {
              finalTranscriptRef.current = appendSegment(
                finalTranscriptRef.current,
                cleanFinal
              );
              setFinalTranscript(finalTranscriptRef.current);
              translateFinalPhrase(cleanFinal);
            }
          } else {
            interimBuffer += textChunk;
          }
        }

        setInterimTranscript(interimBuffer.trim());
      };

      recognition.onerror = (event) => {
        const code = event?.error;
        if (code === 'no-speech') {
          return;
        }

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          manualStopRef.current = true;
          setErrorMessage(
            'Microphone permission denied. Please allow microphone access in your browser.'
          );
          setStatus(APP_STATUS.MIC_DENIED);
          setIsListening(false);
          setIsStarting(false);
          return;
        }

        if (code === 'audio-capture') {
          manualStopRef.current = true;
          setErrorMessage('No microphone was found or audio capture is unavailable.');
          setStatus(APP_STATUS.RECOGNITION_FAILED);
          setIsListening(false);
          setIsStarting(false);
          return;
        }

        if (code === 'aborted' && manualStopRef.current) {
          return;
        }

        manualStopRef.current = true;
        setErrorMessage(`Speech recognition error: ${code || 'unknown error'}.`);
        setStatus(APP_STATUS.RECOGNITION_FAILED);
        setIsListening(false);
        setIsStarting(false);
      };

      recognition.onend = () => {
        setInterimTranscript('');

        if (!manualStopRef.current && recognitionRef.current === recognition) {
          try {
            recognition.start();
            return;
          } catch {
            // Fall through to stopped state if restart fails
          }
        }

        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        setIsListening(false);
        setIsStarting(false);
        setIsStopping(false);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch (err) {
        recognitionRef.current = null;
        usingWebSpeechRef.current = false;
        setIsListening(false);
        setIsStarting(false);
        setErrorMessage(err.message || 'Could not start browser speech recognition.');
        setStatus(APP_STATUS.RECOGNITION_FAILED);
      }
      return;
    }

    // Fallback to Python backend speech worker when Web Speech API is unavailable
    usingWebSpeechRef.current = false;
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
  }, [engine, isListening, isStarting, translateFinalPhrase]);

  const handleStopListening = useCallback(async () => {
    if (isStopping) return;
    setIsStopping(true);
    manualStopRef.current = true;

    if (usingWebSpeechRef.current && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      setInterimTranscript('');
      setStatus((prev) =>
        prev === APP_STATUS.COMPLETED ? APP_STATUS.COMPLETED : APP_STATUS.READY
      );
      setIsStopping(false);
      return;
    }

    try {
      await stopSpeechRecognition();
      setIsListening(false);
      setInterimTranscript('');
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
    finalTranscriptRef.current = '';
    setFinalTranscript('');
    setInterimTranscript('');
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
    finalTranscript,
    interimTranscript,
    translation,
    errorMessage,
    handleStartListening,
    handleStopListening,
    handleClear,
  };
}
