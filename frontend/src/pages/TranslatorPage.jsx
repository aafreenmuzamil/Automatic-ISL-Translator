import React from 'react';
import { Header } from '../components/Header';
import { TranslationWorkspace } from '../components/TranslationWorkspace';
import { useSpeechTranslator } from '../hooks/useSpeechTranslator';

export function TranslatorPage() {
  const {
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
  } = useSpeechTranslator();

  return (
    <div className="app-shell">
      <Header backendConnected={backendConnected} />
      <TranslationWorkspace
        backendConnected={backendConnected}
        status={status}
        isListening={isListening}
        isStarting={isStarting}
        isStopping={isStopping}
        engine={engine}
        onEngineChange={setEngine}
        finalTranscript={finalTranscript}
        interimTranscript={interimTranscript}
        translation={translation}
        errorMessage={errorMessage}
        onStartListening={handleStartListening}
        onStopListening={handleStopListening}
        onClear={handleClear}
      />
    </div>
  );
}
