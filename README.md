# ISL Translator — Automatic Indian Sign Language Translator

A full-stack accessibility web application that modernizes the existing Python-based Automatic Indian Sign Language Translator (`main1.py` / `main2.py`) into a React + Vite frontend, Node.js + Express backend, and a dedicated Python speech recognition worker.

## Architecture

- **Frontend (`frontend/`)**: React + Vite single-page accessibility interface (`Header`, `TranslationWorkspace`, `SpeechInput`, `SignOutput`, `StatusIndicator`) communicating with Express via REST and Server-Sent Events (SSE).
- **Backend (`backend/`)**: Node.js + Express server managing:
  - Dynamic scanning and indexing of `ISL_Gifs/` (animated phrase GIFs) and `letters/` (`a.jpg`–`z.jpg` alphabet signs) with path-traversal protection.
  - Phrase matching and sequential alphabet fallback translation.
  - Single-session lifecycle management of the Python speech worker (`python/speech_worker.py`) and real-time SSE streaming (`/api/speech/stream`).
- **Python Speech Worker (`python/speech_worker.py`)**: Preserves the `SpeechRecognition` + `PyAudio` microphone capture and ambient-noise calibration from `main1.py` (PocketSphinx offline) and `main2.py` (Google Speech online), streaming newline-delimited JSON events over `stdout` to Express.
- **Preserved Original Files**: `main1.py`, `main2.py`, `ISL_Gifs/`, `letters/`, and `signlang.png` remain intact (with backups in `backup/`).

## API Endpoints

- `GET /api/health` — Backend status, indexed asset counts, and speech worker availability.
- `GET /api/assets/phrases` — List of indexed phrase GIF assets.
- `GET /api/assets/letters` — List of indexed alphabet image assets.
- `POST /api/translation/text` — Translate `{ "text": "..." }` into a matching phrase GIF or ordered alphabet sign URLs.
- `GET /api/speech/stream` — Server-Sent Events stream for live recognition status, transcripts, translations, and errors.
- `POST /api/speech/start` — Start a single Python microphone recognition session (`{ "engine": "auto" | "google" | "sphinx" }`).
- `POST /api/speech/stop` — Stop the active recognition session cleanly.
- `GET /api/speech/status` — Current recognition session state.

## Running the Application

### 1. Backend
```bash
cd backend
npm install
npm start
```
The backend runs on `http://localhost:5000` (configured in `backend/.env`).

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
The frontend runs on `http://localhost:5173` and proxies `/api` and `/assets` to the Express backend.

### 3. Production Build
```bash
cd frontend
npm run build
```

## Testing

```bash
cd backend
npm test
```
