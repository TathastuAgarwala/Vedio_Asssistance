import os
import tempfile
from groq import Groq
from pydub import AudioSegment

# Groq's free tier enforces a 25 MB per-file upload limit for audio.
# Converting each chunk to mono 16 kHz 64 kbps MP3 keeps 10 min ≈ 4.8 MB.
MAX_UPLOAD_BYTES = 24 * 1024 * 1024


def _get_groq_api_key() -> str:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not set in environment / .env")
    return api_key


def _get_stt_model() -> str:
    return os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo")


def _export_compact_mp3(chunk_path: str, out_path: str, bitrate: str = "64k") -> str:
    audio = AudioSegment.from_file(chunk_path)
    audio = audio.set_channels(1).set_frame_rate(16000)
    audio.export(out_path, format="mp3", bitrate=bitrate)
    return out_path


def _transcribe_file(client: Groq, audio_path: str, language: str) -> str:
    kwargs = {
        "model": _get_stt_model(),
        "response_format": "json",
    }
    # Pass explicit language for English; let Whisper auto-detect for Hinglish/Hindi.
    if language.lower() == "english":
        kwargs["language"] = "en"

    with open(audio_path, "rb") as f:
        result = client.audio.transcriptions.create(
            file=(os.path.basename(audio_path), f.read()),
            **kwargs,
        )
    return (getattr(result, "text", None) or "").strip()


def transcribe_chunk(chunk_path: str, language: str = "english") -> str:
    """Transcribe a single audio chunk using Groq's Whisper API."""
    client = Groq(api_key=_get_groq_api_key())

    tmp_fd, tmp_mp3 = tempfile.mkstemp(suffix=".mp3")
    os.close(tmp_fd)
    try:
        _export_compact_mp3(chunk_path, tmp_mp3, bitrate="64k")
        if os.path.getsize(tmp_mp3) > MAX_UPLOAD_BYTES:
            _export_compact_mp3(chunk_path, tmp_mp3, bitrate="32k")
        return _transcribe_file(client, tmp_mp3, language=language)
    finally:
        if os.path.exists(tmp_mp3):
            os.remove(tmp_mp3)


def transcribe_all(chunks: list, language: str = "english") -> str:
    """Transcribe all audio chunks using Groq's Whisper API."""
    model = _get_stt_model()
    print(f"Using Groq STT ({model}) for transcription.")

    full_transcript = []
    for i, chunk in enumerate(chunks):
        print(f"Transcribing chunk {i + 1}/{len(chunks)}...")
        text = transcribe_chunk(chunk, language=language)
        if text:
            full_transcript.append(text)

    print("Transcription complete.")
    return " ".join(full_transcript).strip()
