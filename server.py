"""FastAPI backend for ConvoMind — Forest Workspace."""

import json
import os
import re
import shutil
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv(override=True)
os.environ.pop("OPENAI_API_KEY", None)

from utils.audio_processor import process_input  # noqa: E402
from core.transcriber import transcribe_all  # noqa: E402
from core.summarizer import summarize, generate_title  # noqa: E402
from core.extractor import (  # noqa: E402
    extract_action_items,
    extract_key_decisions,
    extract_questions,
)
from core.rag_engine import build_rag_chain, load_rag_chain, ask_question  # noqa: E402
from core.llm import get_llm  # noqa: E402
from langchain_core.prompts import ChatPromptTemplate  # noqa: E402
from langchain_core.output_parsers import StrOutputParser  # noqa: E402

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
VECTOR_DB_DIR = Path("vector_db")
VECTOR_DB_DIR.mkdir(parents=True, exist_ok=True)
SESSIONS_FILE = VECTOR_DB_DIR / "sessions.json"

app = FastAPI(title="ConvoMind API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory store for jobs and sessions (sessions persisted to disk)
JOBS: Dict[str, Dict[str, Any]] = {}
SESSIONS: Dict[str, Dict[str, Any]] = {}
RAG_CHAINS: Dict[str, Any] = {}
LOCK = threading.Lock()


def _load_sessions_from_disk():
    if not SESSIONS_FILE.exists():
        return
    try:
        data = json.loads(SESSIONS_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            with LOCK:
                SESSIONS.update(data)
    except Exception:
        pass


def _save_sessions_to_disk():
    try:
        with LOCK:
            payload = json.dumps(SESSIONS, ensure_ascii=False)
        tmp_path = SESSIONS_FILE.with_suffix(".json.tmp")
        tmp_path.write_text(payload, encoding="utf-8")
        os.replace(tmp_path, SESSIONS_FILE)
    except Exception:
        pass


_load_sessions_from_disk()


class ChatRequest(BaseModel):
    session_id: str
    question: str


class UnslopRequest(BaseModel):
    session_id: Optional[str] = None
    text: str


class SettingsRequest(BaseModel):
    mistral_api_key: Optional[str] = None
    sarvam_api_key: Optional[str] = None


def _normalize_language(raw_language: str) -> str:
    val = (raw_language or "english").strip().lower()
    if "hinglish" in val:
        return "hinglish"
    if "hindi" in val:
        return "hindi"
    return "english"


def _set_job_step(job_id: str, step: str, state: str):
    with LOCK:
        if job_id in JOBS:
            JOBS[job_id]["steps"][step] = state
            JOBS[job_id]["current_step"] = step


def _fetch_youtube_transcript_fallback(url: str) -> Optional[str]:
    """Fetch YouTube captions directly when audio download is blocked by server IP."""
    match = re.search(r"(?:v=|youtu\.be/|shorts/|embed/)([A-Za-z0-9_-]{11})", url)
    if not match:
        return None
    video_id = match.group(1)
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError:
        return None

    langs = ["en", "en-US", "en-GB", "hi"]
    try:
        if hasattr(YouTubeTranscriptApi, "get_transcript"):
            entries = YouTubeTranscriptApi.get_transcript(video_id, languages=langs)
            text = " ".join(item.get("text", "") for item in entries).strip()
        else:
            api = YouTubeTranscriptApi()
            fetched = api.fetch(video_id, languages=langs)
            text = " ".join(getattr(snippet, "text", "") for snippet in fetched).strip()
        return text or None
    except Exception:
        return None


def _run_analysis_job(job_id: str, source: str, language: str, source_label: str):
    session_id = job_id
    collection_name = f"session_{session_id}"
    try:
        _set_job_step(job_id, "audio", "active")
        transcript = None
        try:
            chunks = process_input(source)
        except Exception as audio_exc:
            if source.startswith(("http://", "https://")):
                transcript = _fetch_youtube_transcript_fallback(source)
                if not transcript:
                    raise audio_exc
            else:
                raise

        _set_job_step(job_id, "audio", "done")

        _set_job_step(job_id, "transcript", "active")
        if transcript is None:
            transcript = transcribe_all(chunks, language)
        _set_job_step(job_id, "transcript", "done")

        _set_job_step(job_id, "title", "active")
        title = generate_title(transcript)
        _set_job_step(job_id, "title", "done")

        _set_job_step(job_id, "summary", "active")
        summary = summarize(transcript)
        _set_job_step(job_id, "summary", "done")

        _set_job_step(job_id, "extract", "active")
        action_items = extract_action_items(transcript)
        key_decisions = extract_key_decisions(transcript)
        open_questions = extract_questions(transcript)
        _set_job_step(job_id, "extract", "done")

        _set_job_step(job_id, "rag", "active")
        rag_chain = build_rag_chain(transcript, collection_name=collection_name)
        _set_job_step(job_id, "rag", "done")

        session_data = {
            "session_id": session_id,
            "title": title,
            "source": source_label,
            "language": language,
            "transcript": transcript,
            "summary": summary,
            "action_items": action_items,
            "key_decisions": key_decisions,
            "open_questions": open_questions,
            "collection_name": collection_name,
            "created_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "chat_history": [],
        }

        with LOCK:
            RAG_CHAINS[session_id] = rag_chain
            SESSIONS[session_id] = session_data
            JOBS[job_id]["status"] = "completed"
            JOBS[job_id]["result"] = session_data
        _save_sessions_to_disk()
    except Exception as exc:
        with LOCK:
            if job_id in JOBS:
                for k, v in list(JOBS[job_id]["steps"].items()):
                    if v == "active":
                        JOBS[job_id]["steps"][k] = "error"
                JOBS[job_id]["status"] = "failed"
                JOBS[job_id]["error"] = str(exc)


@app.get("/api/health")
def health():
    has_sarvam = bool(os.getenv("SARVAM_API_KEY"))
    has_mistral = bool(os.getenv("MISTRAL_API_KEY"))
    llm_name = "Mistral" if has_mistral else ("Sarvam" if has_sarvam else "API key needed")
    return {
        "status": "ok",
        "sarvam": has_sarvam,
        "mistral": has_mistral,
        "llm_provider": llm_name,
        "engine_label": "Sarvam & Mistral ready" if (has_sarvam and has_mistral) else llm_name,
    }


@app.post("/api/analyze")
async def analyze_media(
    url: Optional[str] = Form(default=None),
    language: str = Form(default="english"),
    file: Optional[UploadFile] = File(default=None),
):
    lang = _normalize_language(language)
    source_path: Optional[str] = None
    source_label: str = ""

    if file is not None and file.filename:
        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", file.filename)
        dest = UPLOAD_DIR / f"{uuid.uuid4().hex[:8]}_{safe_name}"
        with dest.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        source_path = str(dest.resolve())
        source_label = file.filename
    elif url and url.strip():
        source_path = url.strip()
        source_label = url.strip()
    else:
        raise HTTPException(status_code=400, detail="Provide a YouTube URL, file path, or upload a media file.")

    job_id = uuid.uuid4().hex[:10]
    with LOCK:
        JOBS[job_id] = {
            "job_id": job_id,
            "status": "processing",
            "current_step": "audio",
            "steps": {
                "audio": "pending",
                "transcript": "pending",
                "title": "pending",
                "summary": "pending",
                "extract": "pending",
                "rag": "pending",
            },
            "result": None,
            "error": None,
        }

    thread = threading.Thread(
        target=_run_analysis_job,
        args=(job_id, source_path, lang, source_label),
        daemon=True,
    )
    thread.start()

    return {"job_id": job_id, "status": "processing"}


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    with LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        return job


@app.get("/api/sessions")
def list_sessions():
    with LOCK:
        items: List[Dict[str, Any]] = []
        for s in reversed(list(SESSIONS.values())):
            items.append({
                "session_id": s["session_id"],
                "title": s["title"],
                "source": s["source"],
                "language": s["language"],
                "created_at": s["created_at"],
            })
        return {"sessions": items}


@app.get("/api/sessions/{session_id}")
def get_session(session_id: str):
    with LOCK:
        session = SESSIONS.get(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        return session


@app.post("/api/chat")
def chat_with_session(req: ChatRequest):
    question = req.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    with LOCK:
        session = SESSIONS.get(req.session_id)
        rag_chain = RAG_CHAINS.get(req.session_id)

    if not session:
        raise HTTPException(status_code=404, detail="Session not found. Analyze a video or audio file first.")

    try:
        if rag_chain is None:
            rag_chain = load_rag_chain(collection_name=session["collection_name"])
            with LOCK:
                RAG_CHAINS[req.session_id] = rag_chain

        answer = ask_question(rag_chain, question)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Chat failed: {exc}")

    with LOCK:
        session["chat_history"].append({"role": "user", "content": question})
        session["chat_history"].append({"role": "assistant", "content": answer})
    _save_sessions_to_disk()

    return {"answer": answer, "chat_history": session["chat_history"]}


@app.post("/api/unslop")
def unslop_notes(req: UnslopRequest):
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text cannot be empty.")

    llm = get_llm(temperature=0.2)
    prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            "Rewrite the provided meeting notes or summary so it sounds crisp, direct, and human-written. "
            "Remove AI cliches, filler phrases ('delve', 'leverage', 'crucial', 'in conclusion', 'it is important to note'), "
            "and redundant hedging while preserving every concrete fact, decision, owner, and deadline.",
        ),
        ("human", "{text}"),
    ])
    chain = prompt | llm | StrOutputParser()
    cleaned = chain.invoke({"text": text})
    return {"cleaned_text": cleaned}


@app.post("/api/settings")
def update_settings(req: SettingsRequest):
    env_path = Path(".env")
    existing = {}
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                existing[k.strip()] = v.strip()

    if req.mistral_api_key is not None and req.mistral_api_key.strip():
        os.environ["MISTRAL_API_KEY"] = req.mistral_api_key.strip()
        existing["MISTRAL_API_KEY"] = req.mistral_api_key.strip()
    if req.sarvam_api_key is not None and req.sarvam_api_key.strip():
        os.environ["SARVAM_API_KEY"] = req.sarvam_api_key.strip()
        existing["SARVAM_API_KEY"] = req.sarvam_api_key.strip()

    env_path.write_text(
        "\n".join(f"{k}={v}" for k, v in existing.items()) + "\n",
        encoding="utf-8",
    )
    return health()


# Serve built React frontend if available
_DIST_DIR = Path(__file__).parent / "frontend" / "dist"
if _DIST_DIR.exists():
    from fastapi.staticfiles import StaticFiles

    app.mount("/", StaticFiles(directory=str(_DIST_DIR), html=True), name="frontend")
