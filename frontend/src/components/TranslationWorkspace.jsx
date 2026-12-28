import React from 'react';
import { SpeechInput } from './SpeechInput';
import { SignOutput } from './SignOutput';

export function TranslationWorkspace({
  backendConnected,
  status,
  isListening,
  isStarting,
  isStopping,
  engine,
  onEngineChange,
  translation,
  errorMessage,
  onStartListening,
  onStopListening,
  onClear,
}) {
  return (
    <main className="workspace">
      <div className="workspace__grid">
        <SpeechInput
          backendConnected={backendConnected}
          status={status}
          isListening={isListening}
          isStarting={isStarting}
          isStopping={isStopping}
          engine={engine}
          onEngineChange={onEngineChange}
          hasTranslation={Boolean(translation)}
          onStartListening={onStartListening}
          onStopListening={onStopListening}
          onClear={onClear}
          errorMessage={errorMessage}
        />

        <SignOutput status={status} translation={translation} />
      </div>
    </main>
  );
}
