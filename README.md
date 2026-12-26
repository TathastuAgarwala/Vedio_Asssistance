# ConvoMind — Forest Workspace (AI Video & Meeting Assistant)

![ConvoMind — Forest Workspace](docs/convomind-hero.jpg)

An end-to-end **AI Video & Meeting Intelligence** application with a standalone **ConvoMind — Forest Workspace** HTML/Tailwind UI (`frontend/index.html`) and a **FastAPI** backend powered by **Groq API** (`whisper-large-v3-turbo` for speech-to-text, `openai/gpt-oss-120b` for summarization, extraction, and Q&A), **LangChain**, and per-session **ChromaDB** RAG.

---

## Full Pipeline Architecture

![ConvoMind RAG Pipeline Architecture](docs/pipeline-architecture.jpg)

```mermaid
flowchart LR
    A["YouTube URL / Uploaded Media<br/>(MP4, MKV, MOV, MP3, M4A, WAV)"] --> B["Audio Processor<br/>(yt-dlp + FFmpeg + pydub)<br/>10-min WAV chunks"]
    B --> C["Compact MP3 Export<br/>(mono 16 kHz, 64 kbps)"]
    C --> D["Groq Whisper STT<br/>(whisper-large-v3-turbo)<br/>English or Hindi + English Auto"]
    D --> E["Full Transcript"]
    E --> F["Title Generator<br/>(core/summarizer.py)"]
    E --> G["Map-Reduce Summarizer<br/>(core/summarizer.py)"]
    E --> H["Action Items, Decisions,<br/>Open Questions (core/extractor.py)"]
    E --> I["Text Splitter + Embeddings<br/>(all-MiniLM-L6-v2)"]
    I --> J["ChromaDB Vector Store<br/>(per-session collection)"]
    J --> K["LCEL RAG Chat<br/>(POST /api/chat)"]
    G --> L["Unslop Summary<br/>(POST /api/unslop)"]
```

---

## Pipeline Stages Explained

1. **Media Acquisition & Chunking ([utils/audio_processor.py](utils/audio_processor.py))**
   - **YouTube URLs**: Downloaded via `yt-dlp` (Node.js JS runtime support) with automatic fallback across `m4a` (`140`), HLS (`m3u8`), `mweb`, `android_vr`, `web_embedded`, and default `bestaudio` to handle YouTube HTTP 403 errors cleanly.
   - **Local Files**: Uploaded from your laptop via the UI (or passed as a local file path) and converted to mono 16 kHz `.wav` via `pydub`.
   - **Chunking**: Audio is split into 10-minute `.wav` chunks for reliable transcription.

2. **Speech-to-Text Transcription ([core/transcriber.py](core/transcriber.py))**
   - Uses **Groq Whisper API** (`GROQ_STT_MODEL`, default `whisper-large-v3-turbo`) — no local Whisper weights or Sarvam dependency required.
   - Exports each chunk to a temporary compact mono 16 kHz `64k` MP3 (automatically drops to `32k` if > 24 MB) to stay comfortably under Groq's 25 MB upload limit.
   - **Language mode**: Passes `language="en"` in **English only** mode, or lets Whisper auto-detect in **Hindi + English (Auto)** mode.

3. **Title, Summary & Structured Extraction ([core/summarizer.py](core/summarizer.py), [core/extractor.py](core/extractor.py))**
   - Powered by **Groq Chat LLM** via `langchain-groq` (`GROQ_MODEL`, default `openai/gpt-oss-120b`).
   - **Title**: Generates a short session title (max 8 words) from the transcript.
   - **Summary**: Map-reduce summarization over 3,000-character chunks combined into concise bullet points.
   - **Extraction**: Extracts numbered **Action Items** (task, owner, deadline), **Key Decisions**, and **Open Questions**.

4. **RAG Vector Store & Chat ([core/vector_store.py](core/vector_store.py), [core/rag_engine.py](core/rag_engine.py))**
   - Splits the transcript into 500-character chunks (50 overlap), embeds them with `sentence-transformers` (`all-MiniLM-L6-v2` on CPU), and indexes them into an isolated per-session **ChromaDB** collection (`session_<id>`).
   - Queries retrieve the top `k=4` relevant chunks and answer strictly from transcript context using a LangChain LCEL chain.

5. **Unslop Summary ([server.py](server.py))**
   - `POST /api/unslop` rewrites generated summaries to remove filler, buzzwords, and AI-sounding phrasing while keeping every fact, owner, deadline, and decision intact.

---

## Frontend Features (ConvoMind — Forest Workspace)

All UI lives in a single standalone file ([frontend/index.html](frontend/index.html)) — no Node/Vite build step needed.

- **Interactive 3D Holocron Cube**: Smooth 3D CSS rotation with pointer-drag inertia.
- **Full-Screen Dynamic Theme Switcher**: 8 preset palettes + custom color picker that updates the cube, aura, borders, surfaces, and accents live.
- **Single Hindi + English Toggle Button**: One-click switch between **Hindi + English (Auto)** and **English only**.
- **Laptop File Upload + YouTube URL**: Attach local video/audio files (`mp4`, `mkv`, `mov`, `avi`, `webm`, `mp3`, `wav`, `m4a`, `ogg`, `flac`, `aac`) or paste a YouTube URL.
- **Workspace Sidebar**: Collapsible navigation (`Audio chat`, `Brief & notes`), persistent **Recordings** history (`vector_db/sessions.json`), and **Groq ready** status badge.
- **Live Pipeline Progress**: Real-time polling of all 6 stages (`Audio`, `Transcription`, `Title`, `Summary`, `Extraction`, `RAG index`).
- **Audio Chat & Brief/Notes Views**: Multi-turn transcript Q&A, collapsible full transcript, and one-click **Unslop summary**.

---

## API Endpoints ([server.py](server.py))

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Serves the standalone ConvoMind Forest Workspace UI |
| `GET` | `/api/health` | Health check (`{"status": "ok"}`) |
| `POST` | `/api/analyze` | Starts async analysis job (`url` or `file`, `language`) |
| `GET` | `/api/jobs/{job_id}` | Polls live step progress and final session result |
| `GET` | `/api/sessions` | Lists all analyzed recordings (persisted in `vector_db/sessions.json`) |
| `GET` | `/api/sessions/{session_id}` | Fetches full session data (transcript, summary, notes, chat) |
| `POST` | `/api/chat` | Queries the session's ChromaDB RAG chain |
| `POST` | `/api/unslop` | Strips AI filler from generated summary notes |

---

## Project Structure

```text
Vedio_Asssistance/
├── core/
│   ├── extractor.py        # Action items, key decisions, open questions (Groq)
│   ├── rag_engine.py       # LangChain LCEL RAG chain & query runner (Groq)
│   ├── summarizer.py       # Map-reduce summary & title generation (Groq)
│   ├── transcriber.py      # Groq Whisper API STT (English / Hindi + English)
│   └── vector_store.py     # HuggingFace embeddings + per-session ChromaDB
├── utils/
│   └── audio_processor.py  # yt-dlp YouTube download (403 fallback), pydub WAV & chunking
├── frontend/
│   └── index.html          # Standalone ConvoMind Forest Workspace UI
├── docs/                   # README banner & architecture images
├── server.py               # FastAPI server + static serving of frontend/index.html
├── main.py                 # Optional CLI pipeline runner
├── Requirements.txt        # Python dependencies
├── Dockerfile              # Single-stage Python 3.11 + FFmpeg + Node.js image
├── render.yaml             # Render Web Service config
└── .gitignore
```

---

## Setup & Running Locally

### Prerequisites
- **Python 3.10+** (Python 3.11/3.12 recommended)
- **Node.js** (used by `yt-dlp` for YouTube JS extraction)
- **FFmpeg** installed and available on `PATH`

### 1. Environment Variables
Create a `.env` file in the project root:

```env
GROQ_API_KEY=your_groq_api_key

# Optional overrides
# GROQ_MODEL=openai/gpt-oss-120b
# GROQ_STT_MODEL=whisper-large-v3-turbo
```

### 2. Install Dependencies
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r Requirements.txt
```

### 3. Start the Application
```powershell
python server.py
```
Open **`http://127.0.0.1:8000`** in your browser.

### 4. Optional CLI Mode
```powershell
python main.py
```

---

## Deployment (Docker / Render)

The repository includes a single-stage `Dockerfile` (Python 3.11-slim + `ffmpeg` + `nodejs`) and `render.yaml`.
When deploying on Render, set **`GROQ_API_KEY`** in the service environment variables.
