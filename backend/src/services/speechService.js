const { spawn } = require('child_process');
const fs = require('fs');
const readline = require('readline');
const config = require('../config/env');
const translationService = require('./translationService');

class SpeechService {
  constructor() {
    this.activeProcess = null;
    this.status = 'ready'; // ready | calibrating | listening | processing | error
    this.engine = config.defaultSpeechEngine;
    this.lastError = null;
    this.clients = new Set();
    this.isStopping = false;
  }

  addClient(res) {
    this.clients.add(res);
    this.sendToClient(res, 'status', {
      status: this.status,
      isListening: this.isActive(),
      engine: this.engine,
      error: this.lastError,
    });
  }

  removeClient(res) {
    this.clients.delete(res);
  }

  sendToClient(res, event, data) {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      this.clients.delete(res);
    }
  }

  broadcast(event, data) {
    for (const client of this.clients) {
      this.sendToClient(client, event, data);
    }
  }

  isActive() {
    return this.activeProcess !== null && !this.activeProcess.killed;
  }

  getState() {
    return {
      status: this.status,
      isListening: this.isActive(),
      engine: this.engine,
      lastError: this.lastError,
      workerAvailable: fs.existsSync(config.pythonWorkerPath),
    };
  }

  start(requestedEngine) {
    if (this.isActive()) {
      const err = new Error('A speech recognition session is already active.');
      err.statusCode = 409;
      throw err;
    }

    if (!fs.existsSync(config.pythonWorkerPath)) {
      const err = new Error('Python speech recognition worker script was not found.');
      err.statusCode = 500;
      throw err;
    }

    const engine = ['auto', 'google', 'sphinx'].includes(requestedEngine)
      ? requestedEngine
      : config.defaultSpeechEngine;

    this.engine = engine;
    this.lastError = null;
    this.isStopping = false;
    this.status = 'calibrating';

    const child = spawn(
      config.pythonExecutable,
      ['-u', config.pythonWorkerPath, '--engine', engine],
      {
        cwd: config.projectRoot,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      }
    );

    this.activeProcess = child;
    this.broadcast('status', {
      status: 'calibrating',
      isListening: true,
      engine: this.engine,
    });

    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      let eventData;
      try {
        eventData = JSON.parse(trimmed);
      } catch {
        return;
      }

      if (eventData.type === 'status') {
        this.status = eventData.status === 'stopped' ? 'ready' : eventData.status;
        this.broadcast('status', {
          status: this.status,
          isListening: eventData.status !== 'stopped' && this.isActive(),
          engine: this.engine,
          hasSphinx: eventData.hasSphinx,
        });
      } else if (eventData.type === 'result') {
        const translation = translationService.translateText(eventData.text);
        this.broadcast('transcript', {
          text: eventData.text,
          engine: eventData.engine,
          translation,
          timestamp: new Date().toISOString(),
        });
      } else if (eventData.type === 'error') {
        this.lastError = {
          code: eventData.code || 'RECOGNITION_FAILED',
          message: eventData.message || 'Speech recognition failed.',
        };
        this.broadcast('speech_error', this.lastError);
      }
    });

    let stderrBuffer = '';
    child.stderr.on('data', (chunk) => {
      stderrBuffer += chunk.toString();
    });

    child.on('error', (err) => {
      this.activeProcess = null;
      this.status = 'error';
      this.lastError = {
        code: 'PYTHON_PROCESS_ERROR',
        message: `Failed to start Python speech worker: ${err.message}`,
      };
      this.broadcast('speech_error', this.lastError);
      this.broadcast('status', {
        status: 'ready',
        isListening: false,
        engine: this.engine,
      });
    });

    child.on('close', (code) => {
      rl.close();
      const wasStopping = this.isStopping;
      this.activeProcess = null;
      this.isStopping = false;

      if (!wasStopping && code !== 0 && code !== null && !this.lastError) {
        const details = stderrBuffer.trim();
        this.lastError = {
          code: 'PYTHON_PROCESS_ERROR',
          message: details
            ? `Speech worker exited unexpectedly: ${details.split('\n').slice(-1)[0]}`
            : `Speech worker exited unexpectedly with code ${code}.`,
        };
        this.broadcast('speech_error', this.lastError);
      }

      this.status = 'ready';
      this.broadcast('status', {
        status: 'ready',
        isListening: false,
        engine: this.engine,
      });
    });

    return this.getState();
  }

  stop() {
    if (!this.activeProcess) {
      this.status = 'ready';
      return { stopped: true, wasActive: false };
    }

    this.isStopping = true;
    const proc = this.activeProcess;

    try {
      if (proc.stdin && !proc.stdin.destroyed) {
        proc.stdin.write(JSON.stringify({ cmd: 'stop' }) + '\n');
      }
    } catch {
      // Ignore stdin write error if process already closed
    }

    // Force kill fallback if Python is blocked in PyAudio read
    setTimeout(() => {
      if (this.activeProcess === proc && !proc.killed) {
        try {
          proc.kill('SIGTERM');
        } catch {
          // Ignore
        }
      }
    }, 1500);

    return { stopped: true, wasActive: true };
  }
}

module.exports = new SpeechService();
