import React from 'react';
import { Mic, Square, Trash2, AlertTriangle } from 'lucide-react';
import { StatusIndicator } from './StatusIndicator';

export function SpeechInput({
  backendConnected,
  status,
  isListening,
  isStarting,
  isStopping,
  engine,
  onEngineChange,
  hasTranslation,
  onStartListening,
  onStopListening,
  onClear,
  errorMessage,
}) {
  return (
    <section className="panel" aria-labelledby="speech-input-heading">
      <div className="panel__header">
        <div>
          <h2 id="speech-input-heading" className="panel__title">
            Live Speech Input
          </h2>
          <p className="panel__description">
            Speak into your microphone to display the matching Indian Sign Language visual.
          </p>
        </div>
        <StatusIndicator status={status} />
      </div>

      <div className="mic-status-row">
        <div className="mic-indicator">
          <span
            className={`mic-dot ${isListening ? 'mic-dot--active' : ''}`}
            aria-hidden="true"
          />
          <span className="mic-indicator__label">
            Microphone: <strong>{isListening ? 'Active' : 'Idle'}</strong>
          </span>
        </div>

        <label className="engine-select-label">
          <span>Engine</span>
          <select
            className="engine-select"
            value={engine}
            onChange={(e) => onEngineChange(e.target.value)}
            disabled={isListening || isStarting}
            aria-label="Speech recognition engine"
          >
            <option value="auto">Auto</option>
            <option value="google">Google Speech</option>
          </select>
        </label>
      </div>

      <div className="controls-row">
        <button
          type="button"
          className="btn btn--primary"
          onClick={onStartListening}
          disabled={!backendConnected || isListening || isStarting}
        >
          <Mic size={16} aria-hidden="true" />
          <span>{isStarting ? 'Starting...' : 'Start Listening'}</span>
        </button>

        <button
          type="button"
          className="btn btn--danger"
          onClick={onStopListening}
          disabled={!isListening || isStopping}
        >
          <Square size={15} aria-hidden="true" />
          <span>{isStopping ? 'Stopping...' : 'Stop Listening'}</span>
        </button>

        <button
          type="button"
          className="btn btn--ghost"
          onClick={onClear}
          disabled={!hasTranslation && !errorMessage}
        >
          <Trash2 size={15} aria-hidden="true" />
          <span>Clear Output</span>
        </button>
      </div>

      {errorMessage && (
        <div className="alert-banner" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}
    </section>
  );
}
