import json
import os
import shutil
import tempfile
import threading
import time
import uuid
from pathlib import Path

from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent / ".env", override=True)

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
import redis as redis_lib
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate

from utils.audio_processor import process_input
from core.transcriber import transcribe_all
from core.summarizer import generate_title, get_llm, summarize
from core.extractor import (
    extract_action_items,
    extract_key_decisions,
    extract_questions,
)
from core.rag_engine import ask_question, build_rag_chain

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_HTML = BASE_DIR / "frontend" / "index.html"
VECTOR_DB_DIR = BASE_DIR / "vector_db"
SESSIONS_FILE = VECTOR_DB_DIR / "sessions.json"

def _get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return get_remote_address(request)


REDIS_URL = os.getenv("REDIS_URL", "").strip()
DAILY_ANALYZE_LIMIT = int(os.getenv("DAILY_ANALYZE_LIMIT", "30"))

limiter = Limiter(
    key_func=_get_client_ip,
    storage_uri=REDIS_URL if REDIS_URL else "memory://",
)

_redis_client = None
if REDIS_URL:
    try:
        _redis_client = redis_lib.from_url(REDIS_URL, decode_responses=True)
    except Exception as exc:
        print(f"Warning: could not initialize Redis client ({exc}); daily quota disabled.")

app = FastAPI(title="ConvoMind — Forest Workspace")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


def _check_daily_quota() -> None:
    """Enforce a global daily cap on /api/analyze across all IPs when Redis is configured."""
    if not _redis_client:
        return
    try:
        key = f"convomind:daily_analyze:{time.strftime('%Y-%m-%d')}"
        count = _redis_client.incr(key)
        if count == 1:
            _redis_client.expire(key, 86400)
        if count > DAILY_ANALYZE_LIMIT:
            raise HTTPException(
                status_code=429,
                detail="Daily analysis quota reached. Please try again tomorrow.",
            )
    except HTTPException:
        raise
    except Exception as exc:
        print(f"Warning: Redis daily quota check failed ({exc}).")

JOBS: dict[str, dict] = {}
SESSIONS: dict[str, dict] = {}
RAG_CHAINS: dict[str, object] = {}
_LOCK = threading.Lock()


def _load_sessions() -> None:
    if not SESSIONS_FILE.exists():
        return
    try:
        data = json.loads(SESSIONS_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            SESSIONS.update(data)
    except Exception:
        pass


def _save_sessions() -> None:
    VECTOR_DB_DIR.mkdir(parents=True, exist_ok=True)
    tmp_path = SESSIONS_FILE.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(SESSIONS, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(tmp_path, SESSIONS_FILE)


_load_sessions()


def _initial_steps() -> dict[str, str]:
    return {
        "audio": "pending",
        "transcript": "pending",
        "title": "pending",
        "summary": "pending",
        "extract": "pending",
        "rag": "pending",
    }


def _set_step(job_id: str, step: str, state: str) -> None:
    with _LOCK:
        if job_id in JOBS:
            JOBS[job_id]["steps"][step] = state


def _run_pipeline_job(
    job_id: str,
    source: str,
    language: str,
    display_source: str,
    job_dir: str,
) -> None:
    session_id = uuid.uuid4().hex[:12]
    collection_name = f"session_{session_id}"
    try:
        _set_step(job_id, "audio", "active")
        chunks = process_input(source, work_dir=job_dir)
        _set_step(job_id, "audio", "done")

        _set_step(job_id, "transcript", "active")
        transcript = transcribe_all(chunks, language=language)
        _set_step(job_id, "transcript", "done")

        # Transcription is complete; remove all temporary audio/chunk files immediately.
        shutil.rmtree(job_dir, ignore_errors=True)

        _set_step(job_id, "title", "active")
        title = generate_title(transcript)
        _set_step(job_id, "title", "done")

        _set_step(job_id, "summary", "active")
        summary = summarize(transcript)
        _set_step(job_id, "summary", "done")

        _set_step(job_id, "extract", "active")
        action_items = extract_action_items(transcript)
        key_decisions = extract_key_decisions(transcript)
        open_questions = extract_questions(transcript)
        _set_step(job_id, "extract", "done")

        _set_step(job_id, "rag", "active")
        rag_chain = build_rag_chain(transcript, collection_name=collection_name)
        _set_step(job_id, "rag", "done")

        session = {
            "session_id": session_id,
            "collection_name": collection_name,
            "created_at": time.strftime("%Y-%m-%d %H:%M"),
            "source": display_source,
            "language": language,
            "title": title,
            "transcript": transcript,
            "summary": summary,
            "action_items": action_items,
            "key_decisions": key_decisions,
            "open_questions": open_questions,
            "chat_history": [],
        }

        with _LOCK:
            RAG_CHAINS[session_id] = rag_chain
            SESSIONS[session_id] = session
            _save_sessions()
            JOBS[job_id]["status"] = "done"
            JOBS[job_id]["session_id"] = session_id
            JOBS[job_id]["result"] = session
    except Exception as exc:
        with _LOCK:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["error"] = str(exc)
            for k, v in JOBS[job_id]["steps"].items():
                if v == "active":
                    JOBS[job_id]["steps"][k] = "pending"
    finally:
        if job_dir and os.path.exists(job_dir):
            shutil.rmtree(job_dir, ignore_errors=True)


class ChatRequest(BaseModel):
    session_id: str
    question: str = Field(..., min_length=1, max_length=1000)


class UnslopRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=15000)


@app.get("/")
def serve_index():
    return FileResponse(FRONTEND_HTML)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "rate_limit_backend": "redis" if REDIS_URL else "memory",
    }


@app.post("/api/analyze")
@limiter.limit("3/hour")
async def start_analysis(
    request: Request,
    url: str = Form(""),
    language: str = Form("hinglish"),
    file: UploadFile | None = File(None),
):
    job_dir = tempfile.mkdtemp(prefix="convomind_")
    try:
        if file is not None and file.filename:
            ext = Path(file.filename).suffix or ".mp4"
            temp_path = os.path.join(job_dir, f"upload{ext}")
            with open(temp_path, "wb") as out_f:
                out_f.write(await file.read())
            source = temp_path
            display_source = file.filename
        elif url.strip():
            source = url.strip()
            display_source = source
        else:
            raise HTTPException(
                status_code=400,
                detail="Provide a YouTube URL/file path or upload a video/audio file.",
            )
        _check_daily_quota()
    except Exception:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise

    lang = "english" if language.lower() == "english" else "hinglish"
    job_id = uuid.uuid4().hex[:12]
    with _LOCK:
        JOBS[job_id] = {
            "job_id": job_id,
            "status": "running",
            "steps": _initial_steps(),
            "error": None,
            "session_id": None,
            "result": None,
        }

    thread = threading.Thread(
        target=_run_pipeline_job,
        args=(job_id, source, lang, display_source, job_dir),
        daemon=True,
    )
    thread.start()
    return {"job_id": job_id}


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    with _LOCK:
        job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.get("/api/sessions")
def list_sessions():
    with _LOCK:
        items = [
            {
                "session_id": s["session_id"],
                "title": s.get("title", "Untitled meeting"),
                "source": s.get("source", ""),
                "language": s.get("language", "hinglish"),
                "created_at": s.get("created_at", ""),
            }
            for s in reversed(list(SESSIONS.values()))
        ]
    return {"sessions": items}


@app.get("/api/sessions/{session_id}")
def get_session(session_id: str):
    with _LOCK:
        session = SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


@app.post("/api/chat")
@limiter.limit("20/minute")
def chat(request: Request, req: ChatRequest):
    question = req.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    with _LOCK:
        session = SESSIONS.get(req.session_id)
        rag_chain = RAG_CHAINS.get(req.session_id)

    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    try:
        if rag_chain is None:
            rag_chain = build_rag_chain(
                session["transcript"],
                collection_name=session.get("collection_name", f"session_{req.session_id}"),
            )
            with _LOCK:
                RAG_CHAINS[req.session_id] = rag_chain

        answer = ask_question(rag_chain, question)

        with _LOCK:
            session.setdefault("chat_history", []).append({"role": "user", "content": question})
            session["chat_history"].append({"role": "assistant", "content": answer})
            _save_sessions()

        return {"answer": answer}
    except Exception as exc:
        return JSONResponse(status_code=500, content={"detail": str(exc)})


@app.post("/api/unslop")
@limiter.limit("10/minute")
def unslop_notes(request: Request, req: UnslopRequest):
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Nothing to polish.")
    try:
        prompt = ChatPromptTemplate.from_messages([
            (
                "system",
                "Rewrite these meeting notes to remove filler, buzzwords, and AI-sounding phrasing. "
                "Keep every fact, owner, deadline, and decision intact. Return concise bullet points only.",
            ),
            ("human", "{text}"),
        ])
        chain = prompt | get_llm() | StrOutputParser()
        return {"text": chain.invoke({"text": text})}
    except Exception as exc:
        return JSONResponse(status_code=500, content={"detail": str(exc)})


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=False)
