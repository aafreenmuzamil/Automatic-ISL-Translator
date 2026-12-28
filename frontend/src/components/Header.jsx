import React from 'react';

export function Header({ backendConnected }) {
  return (
    <header className="app-header">
      <div className="app-header__inner">
        <div className="brand">
          <div className="brand__mark" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
              <rect width="28" height="28" rx="8" fill="#0F2942" />
              <path
                d="M9 17.5V10.5C9 9.67 9.67 9 10.5 9C11.33 9 12 9.67 12 10.5V14.5M12 14.5V8.5C12 7.67 12.67 7 13.5 7C14.33 7 15 7.67 15 8.5V14.5M15 14.5V9.5C15 8.67 15.67 8 16.5 8C17.33 8 18 8.67 18 9.5V15.5L19.4 14.1C19.95 13.55 20.85 13.55 21.4 14.1C21.95 14.65 21.95 15.55 21.4 16.1L17.4 20.1C16.65 20.85 15.63 21.25 14.58 21.25H12.5C10.57 21.25 9 19.68 9 17.75V17.5Z"
                stroke="#2DD4BF"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <h1 className="brand__title">ISL Translator</h1>
            <p className="brand__subtitle">Indian Sign Language Communication Assistant</p>
          </div>
        </div>

        <div
          className={`connection-pill ${
            backendConnected ? 'connection-pill--online' : 'connection-pill--offline'
          }`}
          role="status"
          aria-live="polite"
        >
          <span className="connection-pill__dot" aria-hidden="true" />
          <span>{backendConnected ? 'Backend Connected' : 'Backend Disconnected'}</span>
        </div>
      </div>
    </header>
  );
}
