"""
Long-lived speech recognition worker for the ISL Translator backend.

Preserves the SpeechRecognition + PyAudio microphone workflow from main1.py
(PocketSphinx offline) and main2.py (Google Speech API online), streaming
newline-delimited JSON events over stdout to the Express server.
"""

import argparse
import json
import signal
import sys
import threading
import speech_recognition as sr


def is_sphinx_available() -> bool:
    """Return True if PocketSphinx is installed and importable."""
    try:
        import pocketsphinx  # noqa: F401
        return True
    except Exception:
        return False


def emit(payload: dict) -> None:
    """Write a single JSON event line to stdout and flush immediately."""
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def classify_mic_error(exc: Exception) -> tuple[str, str]:
    """Map microphone / PyAudio exceptions to structured error codes."""
    msg = str(exc).lower()
    if "permission" in msg or "access is denied" in msg or "eperm" in msg:
        return (
            "MIC_PERMISSION_DENIED",
            "Microphone permission denied. Please allow microphone access in system settings.",
        )
    if (
        "no default input device" in msg
        or "invalid input device" in msg
        or "could not find pyaudio" in msg
        or "device" in msg
        or "pyaudio" in msg
    ):
        return (
            "MIC_UNAVAILABLE",
            f"Microphone unavailable: {exc}",
        )
    return ("MIC_UNAVAILABLE", f"Could not access microphone: {exc}")


def recognize_audio(
    recognizer: sr.Recognizer, audio: sr.AudioData, engine: str, has_sphinx: bool
) -> tuple[str, str]:
    """
    Recognize speech using the requested engine ('auto', 'google', or 'sphinx').
    Returns (recognized_text, engine_used).
    """
    if engine == "sphinx":
        if not has_sphinx:
            raise RuntimeError(
                "ENGINE_UNAVAILABLE:PocketSphinx offline engine is not installed in the Python environment."
            )
        text = recognizer.recognize_sphinx(audio)
        return text, "sphinx"

    if engine == "google":
        text = recognizer.recognize_google(audio)
        return text, "google"

    # 'auto' mode: prefer Google online, fall back to PocketSphinx if offline/network fails
    try:
        text = recognizer.recognize_google(audio)
        return text, "google"
    except sr.RequestError as net_err:
        if has_sphinx:
            text = recognizer.recognize_sphinx(audio)
            return text, "sphinx"
        raise net_err


def main() -> int:
    parser = argparse.ArgumentParser(description="ISL Translator Speech Worker")
    parser.add_argument(
        "--engine",
        choices=["auto", "google", "sphinx"],
        default="auto",
        help="Speech recognition engine to use.",
    )
    args = parser.parse_args()

    stop_event = threading.Event()
    has_sphinx = is_sphinx_available()

    if args.engine == "sphinx" and not has_sphinx:
        emit(
            {
                "type": "error",
                "code": "ENGINE_UNAVAILABLE",
                "message": "Offline PocketSphinx engine is not installed. Switch to Auto or Google mode.",
            }
        )
        return 1

    def handle_signal(_signum, _frame):
        stop_event.set()

    signal.signal(signal.SIGINT, handle_signal)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, handle_signal)

    def watch_stdin():
        try:
            for line in sys.stdin:
                line = line.strip()
                if not line:
                    continue
                try:
                    data = json.loads(line)
                    if data.get("cmd") in ("stop", "shutdown"):
                        stop_event.set()
                        break
                except json.JSONDecodeError:
                    if line.lower() in ("stop", "quit", "exit"):
                        stop_event.set()
                        break
        except Exception:
            pass

    stdin_thread = threading.Thread(target=watch_stdin, daemon=True)
    stdin_thread.start()

    recognizer = sr.Recognizer()
    recognizer.dynamic_energy_threshold = True

    try:
        with sr.Microphone() as source:
            emit({"type": "status", "status": "calibrating", "hasSphinx": has_sphinx})
            recognizer.adjust_for_ambient_noise(source, duration=0.8)

            while not stop_event.is_set():
                emit({"type": "status", "status": "listening"})
                try:
                    audio = recognizer.listen(source, timeout=4, phrase_time_limit=10)
                except sr.WaitTimeoutError:
                    # Normal idle timeout while waiting for speech; keep listening unless stopped
                    continue

                if stop_event.is_set():
                    break

                emit({"type": "status", "status": "processing"})
                try:
                    text, used_engine = recognize_audio(
                        recognizer, audio, args.engine, has_sphinx
                    )
                    cleaned = text.strip()
                    if cleaned:
                        emit(
                            {
                                "type": "result",
                                "text": cleaned,
                                "engine": used_engine,
                            }
                        )
                    else:
                        emit(
                            {
                                "type": "error",
                                "code": "NO_SPEECH",
                                "message": "No recognizable speech was detected.",
                            }
                        )
                except sr.UnknownValueError:
                    emit(
                        {
                            "type": "error",
                            "code": "NO_SPEECH",
                            "message": "Could not understand the audio. Please speak clearly.",
                        }
                    )
                except sr.RequestError as exc:
                    emit(
                        {
                            "type": "error",
                            "code": "NETWORK_ERROR",
                            "message": f"Speech recognition network error: {exc}",
                        }
                    )
                except RuntimeError as exc:
                    raw = str(exc)
                    if ":" in raw:
                        code, msg = raw.split(":", 1)
                    else:
                        code, msg = "UNKNOWN", raw
                    emit({"type": "error", "code": code, "message": msg})
                except Exception as exc:
                    emit(
                        {
                            "type": "error",
                            "code": "RECOGNITION_FAILED",
                            "message": f"Speech recognition failed: {exc}",
                        }
                    )

    except Exception as exc:
        code, message = classify_mic_error(exc)
        emit({"type": "error", "code": code, "message": message})
        return 1

    emit({"type": "status", "status": "stopped"})
    return 0


if __name__ == "__main__":
    sys.exit(main())
