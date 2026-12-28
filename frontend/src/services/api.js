const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export function resolveAssetUrl(relativePath) {
  if (!relativePath) return '';
  if (relativePath.startsWith('http://') || relativePath.startsWith('https://')) {
    return relativePath;
  }
  return `${API_BASE}${relativePath}`;
}

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Server returned an invalid response (${response.status}).`);
  }

  if (!response.ok || !payload?.success) {
    const message = payload?.error?.message || `Request failed with status ${response.status}.`;
    const err = new Error(message);
    err.code = payload?.error?.code || 'REQUEST_FAILED';
    err.status = response.status;
    throw err;
  }

  return payload;
}

export function fetchHealth() {
  return requestJson('/api/health');
}

export function translateText(text) {
  return requestJson('/api/translation/text', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export function startSpeechRecognition(engine = 'auto') {
  return requestJson('/api/speech/start', {
    method: 'POST',
    body: JSON.stringify({ engine }),
  });
}

export function stopSpeechRecognition() {
  return requestJson('/api/speech/stop', {
    method: 'POST',
  });
}

export function createSpeechEventSource() {
  return new EventSource(`${API_BASE}/api/speech/stream`);
}
