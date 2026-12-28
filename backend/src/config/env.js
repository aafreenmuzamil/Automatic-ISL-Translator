const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const projectRoot = path.resolve(__dirname, '../../..');

function resolvePythonExecutable() {
  if (process.env.PYTHON_PATH && process.env.PYTHON_PATH.trim()) {
    return process.env.PYTHON_PATH.trim();
  }

  const winVenv = path.join(projectRoot, 'venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) {
    return winVenv;
  }

  const unixVenv = path.join(projectRoot, 'venv', 'bin', 'python');
  if (fs.existsSync(unixVenv)) {
    return unixVenv;
  }

  return 'python';
}

module.exports = {
  port: Number(process.env.PORT) || 5000,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  defaultSpeechEngine: process.env.SPEECH_ENGINE || 'auto',
  projectRoot,
  phrasesDir: path.join(projectRoot, 'ISL_Gifs'),
  lettersDir: path.join(projectRoot, 'letters'),
  pythonWorkerPath: path.join(projectRoot, 'python', 'speech_worker.py'),
  pythonExecutable: resolvePythonExecutable(),
};
