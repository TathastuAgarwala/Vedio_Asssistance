# ConvoMind — Forest Workspace (AI Video & Meeting Assistant)

![ConvoMind — Forest Workspace](docs/convomind-hero.jpg)

An end-to-end **AI Video & Meeting Intelligence** application built with a **React + Vite + Tailwind CSS** frontend (**ConvoMind — Forest Workspace**) and a **FastAPI** backend powered by **Whisper**, **Sarvam AI**, **Mistral AI**, **LangChain**, and **ChromaDB** RAG.

---

## Full Pipeline Architecture

![ConvoMind RAG Pipeline Architecture](docs/pipeline-architecture.jpg)

```mermaid
flowchart LR
    A["YouTube URL / Local Media<br/>(MP4, MP3, M4A, WAV)"] --> B["Audio Processor<br/>(yt-dlp + FFmpeg + pydub)<br/>10-min WAV chunks"]
    B --> C{"Language Router"}
    C -- "English" --> D["Local OpenAI Whisper<br/>(tiny / small)"]
    C -- "Hinglish / Hindi" --> E["Sarvam AI STT-Translate<br/>(25s pieces, saaras:v2.5)"]
    D --> F["Full Transcript"]
    E --> F
    F --> G["Title Generator<br/>(core/summarizer.py)"]
    F --> H["Map-Reduce Summarizer<br/>(core/summarizer.py)"]
    F --> I["Action Items, Decisions,<br/>Open Questions (core/extractor.py)"]
    F --> J["Text Splitter + Embeddings<br/>(all-MiniLM-L6-v2)"]
    J --> K["ChromaDB Vector Store<br/>(per-session collection)"]
    K --> L["LCEL RAG Chat<br/>(POST /api/chat)"]
    H --> M["Transcript Unslop<br/>(POST /api/unslop)"]
```

---

## Pipeline Stages Explained

1. **Media Acquisition & Chunking ([utils/audio_processor.py](utils/audio_processor.py))**
   - **YouTube URLs**: Downloaded via `yt-dlp` (with Node.js JS runtime support and `mweb`/`web` fallback) and converted to `.wav` via FFmpeg.
   - **Local Files**: Uploaded via the React UI (or local path) and converted to mono 16 kHz `.wav` via `pydub`.
   - **Chunking**: Audio is split into 10-minute `.wav` chunks for reliable transcription.

2. **Speech-to-Text Transcription ([core/transcriber.py](core/transcriber.py))**
   - **English**: Transcribed locally using OpenAI `whisper` (`WHISPER_MODEL`, default `tiny`).
   - **Hinglish / Hindi**: Sliced into 25-second pieces and sent to Sarvam AI (`https://api.sarvam.ai/speech-to-text-translate`, model `saaras:v2.5`), translating speech to English text.

3. **LLM Routing & Fallback ([core/llm.py](core/llm.py))**
   - Uses **Mistral AI** (`mistral-small-latest`) when `MISTRAL_API_KEY` is configured.
   - Automatically falls back to **Sarvam AI** (`sarvam-105b` via `https://api.sarvam.ai/v1/chat/completions`) when `MISTRAL_API_KEY` is unset or returns a `401`/`402` auth/billing error.

4. **Title, Summary & Structured Extraction ([core/summarizer.py](core/summarizer.py), [core/extractor.py](core/extractor.py))**
   - **Title**: Concise session title generated from the transcript.
   - **Summary**: Map-reduce summarization over 3,000-character chunks combined into bullet points.
   - **Extraction**: Extracts numbered **Action Items** (task, owner, deadline), **Key Decisions**, and **Open Questions**.

5. **RAG Vector Store & Chat ([core/vector_store.py](core/vector_store.py), [core/rag_engine.py](core/rag_engine.py))**
   - Splits the transcript into 500-character chunks (50 overlap), embeds them with `sentence-transformers` (`all-MiniLM-L6-v2` on CPU), and indexes them into a clean per-session **ChromaDB** collection (`session_<id>`).
   - Queries retrieve the top `k=4` relevant chunks and answer strictly from transcript context using a LangChain LCEL chain.

6. **Notes Unslop ([server.py](server.py))**
   - `POST /api/unslop` rewrites generated summaries to remove AI filler and clichés while keeping concrete facts, owners, and decisions intact.

---

## Frontend Features (ConvoMind — Forest Workspace)

- **Interactive 3D Holocron Cube** ([HolocronCube.jsx](frontend/src/components/HolocronCube.jsx)): Smooth 3D CSS rotation with pointer-drag inertia.
- **Full-Screen Dynamic Theme Switcher** ([ThemeSwitcher.jsx](frontend/src/components/ThemeSwitcher.jsx)): 8 preset palettes + custom color picker that updates the cube, aura, borders, surfaces, and accents live.
- **Workspace Sidebar** ([Sidebar.jsx](frontend/src/components/Sidebar.jsx)): Collapsible navigation (`Audio chat`, `Brief & notes`), live `Recordings` history, and backend engine status indicator.
- **Live Pipeline Progress** ([PipelineStatus.jsx](frontend/src/components/PipelineStatus.jsx)): Real-time polling of all 6 backend stages (`audio`, `transcript`, `title`, `summary`, `extract`, `rag`).
- **RAG Audio Chat & Brief/Notes Views** ([AudioChatView.jsx](frontend/src/components/AudioChatView.jsx), [BriefNotesView.jsx](frontend/src/components/BriefNotesView.jsx)): Multi-turn transcript Q&A, one-click transcript copy, and **Unslop summary**.

---

## API Endpoints ([server.py](server.py))

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Returns configured STT/LLM engine status |
| `POST` | `/api/analyze` | Starts async analysis job (`url` or `file`, `language`) |
| `GET` | `/api/jobs/{job_id}` | Polls live step progress and final session result |
| `GET` | `/api/sessions` | Lists all analyzed recordings in memory |
| `GET` | `/api/sessions/{session_id}` | Fetches full session data (transcript, summary, notes, chat) |
| `POST` | `/api/chat` | Queries the session's ChromaDB RAG chain |
| `POST` | `/api/unslop` | Strips AI filler from generated notes |
| `POST` | `/api/settings` | Saves API keys to `.env` |

---

## Project Structure

```text
AI-Video-Assistant--main/
├── core/
│   ├── extractor.py        # Action items, key decisions, open questions
│   ├── llm.py              # Mistral AI + Sarvam AI (sarvam-105b) factory
│   ├── rag_engine.py       # LangChain LCEL RAG chain & query runner
│   ├── summarizer.py       # Map-reduce summary & title generation
│   ├── transcriber.py      # Whisper (English) & Sarvam (Hinglish/Hindi)
│   └── vector_store.py     # HuggingFace embeddings + per-session ChromaDB
├── utils/
│   └── audio_processor.py  # yt-dlp YouTube download, pydub WAV & chunking
├── frontend/
│   ├── src/
│   │   ├── components/     # HolocronCube, ThemeSwitcher, Sidebar, AudioChatView, BriefNotesView, etc.
│   │   ├── utils/theme.js  # Dynamic Forest Workspace CSS variable generator
│   │   ├── App.jsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.js      # Proxies /api to http://127.0.0.1:8000
├── server.py               # FastAPI server + static serving of frontend/dist
├── main.py                 # Optional CLI pipeline runner
├── Requirements.txt        # Python dependencies
└── .gitignore
```

---

## Setup & Running Locally

### Prerequisites
- **Python 3.12** (recommended)
- **Node.js 18+** & **npm**
- **FFmpeg** installed and available on `PATH`

### 1. Environment Variables
Create a `.env` file in the project root:

```env
MISTRAL_API_KEY=your_mistral_api_key
SARVAM_API_KEY=your_sarvam_api_key

# Optional overrides
MISTRAL_MODEL=mistral-small-latest
SARVAM_CHAT_MODEL=sarvam-105b
WHISPER_MODEL=tiny
```

### 2. Backend Setup
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r Requirements.txt
```

### 3. Frontend Build
```powershell
cd frontend
npm install
npm run build
cd ..
```

### 4. Start the Application
Run the FastAPI server (serves both the `/api/*` backend and the built React app):
```powershell
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000
```
Open **`http://127.0.0.1:8000`** in your browser.

*(Optional)* For frontend hot-reload during development, run `npm run dev` inside `frontend/` in a second terminal and open `http://localhost:5173`.

### 5. Optional CLI Mode
```powershell
.\.venv\Scripts\python.exe main.py
```
