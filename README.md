# Nandkumar's AI Recruitment Assistant

An AI-powered, strictly grounded personal recruitment assistant that represents **Nandkumar Laxman Birgad** to recruiters, HR professionals, and hiring managers through a ChatGPT-like interface.

Instead of asking recruiters to read through a static PDF, you can share a link to this chatbot so they can ask questions about skills, education, projects, internship experience, match a Job Description with an explainable score, save private hiring notes, and download the latest verified resume.

> **Core Principle:** Never hallucinate, never fabricate facts, and never exaggerate qualifications. When verified evidence is missing, the assistant clearly says so and recommends contacting Nandkumar directly.

---

## Features

- **Strict Anti-Hallucination RAG:** Answers strictly from verified documents stored in ChromaDB (`all-MiniLM-L6-v2` embeddings + section-aware chunking + calibrated cosine distance threshold).
- **Real-Time SSE Streaming:** Token-by-token responses powered by Groq (`openai/gpt-oss-120b`), FastAPI `StreamingResponse`, `fetch` `ReadableStream`, and `AbortController` (**Stop Generating**).
- **ChatGPT-Like Responsive UI:** Dark/light theme toggle, welcome screen with 8 suggested recruiter questions, Markdown & code block rendering with Copy, Regenerate, 👍/👎 feedback, expandable cited Sources with cosine distance, inline Resume card, smart auto-scroll, and mobile drawer.
- **Session-Private Conversations & Search:** Random 256-bit `HttpOnly` session cookie isolates every recruiter's chats and memories (zero cross-session access). Includes live title & message content search, delete, and clear history.
- **Saved Memories ("Remember" Feature):** Type `"Remember I am hiring for a Python Backend Intern"` or use the Saved Memories modal (create, edit, delete, session-wide or chat-specific). Memories are strictly separated from verified candidate facts in the LLM prompt.
- **Explainable Job Description Matching:** Paste a JD or upload `.pdf` / `.docx` / `.txt` / `.md`. Uses Groq for structured requirement extraction and **deterministic Python weighted math** (`70%` required + `20%` preferred + `10%` experience/education) — no arbitrary LLM percentages.
- **Resume Download & Inline Preview:** Download `latest_resume.pdf` as an attachment or open it inline in a new browser tab.
- **Security & Admin Controls:** Constant-time admin token verification (fail-closed if placeholder), sliding-window per-client rate limiting, file type/size validation, duplicate-safe document replacement, and secret-free `.env.example`.

---

## System Architecture

```mermaid
flowchart LR
    Recruiter["Recruiter Browser (React + Vite + Tailwind v4)"]
    Proxy["Vite Dev Proxy / Reverse Proxy"]
    API["FastAPI Backend"]
    Auth["Security Layer (HttpOnly Session + Rate Limiter)"]
    DB[("SQLite DB (Conversations, Messages, Memories)")]
    VDB[("ChromaDB (Verified Knowledge Vectors)")]
    LLM["Groq API (openai/gpt-oss-120b)"]
    PDF["latest_resume.pdf"]

    Recruiter -->|"REST APIs (Axios)"| Proxy
    Recruiter -->|"SSE Stream (fetch)"| Proxy
    Proxy --> API
    API --> Auth
    API -->|"Session-Scoped CRUD"| DB
    API -->|"Semantic Search"| VDB
    API -->|"Grounded Prompt / JSON Extract"| LLM
    API -->|"Attachment / Inline PDF"| PDF
```

### How Data Flows

1. **Standard & Streaming Chat (`POST /api/chat`, `POST /api/chat/stream`):**
   - Validates rate limit and resolves/creates an `HttpOnly` session cookie.
   - Detects explicit `"Remember ..."` commands (excluding questions ending in `?`) and saves them to `memories` without wasting an LLM call.
   - Loads the last 8 messages (`history`) and relevant session/chat `memories`.
   - Retrieves top 6 verified chunks from ChromaDB filtered by `max_distance=0.8`.
   - If no evidence passes the threshold, returns the safe fallback immediately without calling Groq.
   - Otherwise streams tokens from Groq (`temperature=0.1`) with `RECRUITER NOTES / MEMORY` strictly separated from `VERIFIED INFORMATION`.
   - Emits SSE events: `meta` → `token` (repeated) → `done` (or `error`), and cleans up the Groq stream in `finally` if aborted.

2. **RAG Indexing Pipeline (`backend/app/ai/knowledge.py`):**

```mermaid
flowchart TD
    Doc["PDF / DOCX / TXT / MD"] --> Extract["document_processor.py (extract_text)"]
    Extract --> Split["Section-Aware split_text (550 chars, 100 overlap, heading prefix)"]
    Split --> Embed["SentenceTransformers (all-MiniLM-L6-v2)"]
    Embed --> Store["ChromaDB (nandkumar_verified_knowledge, cosine space)"]
```

- Preserves newlines so ALL-CAPS (`SKILLS`, `EDUCATION`, `WORK EXPERIENCE`, `PROJECTS`) and Markdown (`#`) headings stay intact.
- Prefixes long section sub-chunks with their heading so context is never lost.
- Deletes previous chunks for the same `document_id` before upserting so re-uploads never create duplicates.

3. **Explainable Job Description Matching (`POST /api/job-match`):**
   - Extracts `role_title`, `required_skills`, `preferred_skills`, `experience_years_required`, and `education_required` as structured JSON via Groq.
   - Matches each skill against all verified ChromaDB chunks using word-boundary regex (`(?<![a-z0-9+#])...(?![a-z0-9+#])`), preventing false matches like `java` inside `javascript` or `c` inside `css`/`c++`.
   - Classifies each skill as **match (`1.0`)**, **partial (`0.5`)** (e.g., `RAG` / `Gemini API` for `Generative AI`), or **missing (`0.0`)** (e.g., `Kubernetes`, `AWS`).
   - Computes the weighted score deterministically:
     - **70%** Required Skills
     - **20%** Preferred Skills
     - **10%** Experience (`5` pts) + Education (`5` pts)
     - Missing categories are rescaled cleanly to `100%`.
   - Generates a balanced 3–5 sentence summary strictly from the computed breakdown and verified evidence.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, React Markdown, Axios, Fetch SSE (`ReadableStream` + `AbortController`) |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings, SQLAlchemy |
| **AI & RAG** | Groq SDK (`openai/gpt-oss-120b`), ChromaDB (persistent cosine store), `sentence-transformers/all-MiniLM-L6-v2`, `pypdf`, `python-docx` |
| **Database** | SQLite (with automatic column migration via `init_db()`; configurable to PostgreSQL via `DATABASE_URL`) |
| **Security** | 256-bit `HttpOnly` `SameSite=Lax` session cookies, constant-time `ADMIN_UPLOAD_TOKEN`, sliding-window rate limiter, file validation |

---

## Project Structure

```text
chat bot/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── main.py                        # FastAPI app, CORS, init_db(), router registration
│   ├── requirements.txt
│   ├── test_rag.py                    # Interactive CLI RAG evaluator
│   ├── knowledge_base/
│   │   └── resume/
│   │       └── latest_resume.pdf      # Place verified resume PDF here (gitignored)
│   ├── uploads/                       # Admin-uploaded verified docs (gitignored)
│   ├── chroma_db/                     # Local ChromaDB vector storage (gitignored)
│   └── app/
│       ├── api/
│       │   └── routes.py              # All REST & SSE endpoints
│       ├── core/
│       │   ├── config.py              # Settings & CORS allowed origins
│       │   └── security.py            # Session cookies, admin auth, rate limiter
│       ├── database/
│       │   ├── db.py                  # Engine, session, init_db() SQLite migration
│       │   └── models.py              # Conversation, Message, Memory ORM models
│       ├── schemas/
│       │   └── chat.py                # Pydantic request/response schemas
│       ├── services/
│       │   └── chat_service.py        # Turn prep, history, "Remember" command, persistence
│       └── ai/
│           ├── document_processor.py  # PDF, DOCX, TXT, MD text extraction
│           ├── knowledge.py           # Section-aware chunking, ChromaDB upsert/query
│           ├── prompts.py             # Strict anti-hallucination system prompt
│           ├── llm.py                 # Groq sync & streaming client + memory separation
│           └── job_matching.py        # Explainable JD extraction & deterministic scorer
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js                 # Tailwind v4 plugin + /api dev proxy
    └── src/
        ├── main.jsx
        ├── App.jsx                    # Main layout, streaming state, modals
        ├── index.css                  # Tailwind v4, dark variant, markdown & dot animations
        ├── assets/
        │   ├── profile.jpg            # Original portrait
        │   └── profile-avatar.jpg     # Cropped 440x440 sidebar avatar
        ├── context/
        │   ├── theme-context.js
        │   ├── useTheme.js
        │   └── ThemeContext.jsx       # Persistent dark/light theme provider
        ├── services/
        │   └── api.js                 # Axios REST client + fetch SSE streamChat()
        └── components/
            ├── Sidebar.jsx            # Avatar, New Chat, Search, History, Tools, Theme
            ├── WelcomeScreen.jsx      # Intro + 8 suggested recruiter questions
            ├── MessageBubble.jsx      # Markdown, code copy, regenerate, feedback, sources
            ├── ChatInput.jsx          # Auto-growing composer + Stop Generating button
            ├── MemoriesModal.jsx      # Session-private memories CRUD modal
            ├── JobMatchModal.jsx      # JD paste/upload + weighted score breakdown UI
            └── AboutModal.jsx         # Verified summary & GitHub links modal
```

---

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Backend health check |
| `GET` | `/api/knowledge/status` | Public | Indexed chunk & document counts |
| `POST` | `/api/chat` | Session | Non-streaming grounded chat (`regenerate` supported) |
| `POST` | `/api/chat/stream` | Session | Real-time SSE token stream (`meta`, `token`, `done`, `error`) |
| `GET` | `/api/conversations?q=...` | Session | List/search current session's conversations |
| `GET` | `/api/conversations/{id}` | Session | Fetch messages, sources & feedback for a conversation |
| `DELETE` | `/api/conversations/{id}` | Session | Delete a single conversation |
| `DELETE` | `/api/conversations` | Session | Clear all conversations in current session |
| `POST` | `/api/messages/{id}/feedback` | Session | Save thumbs-up (`"up"`), thumbs-down (`"down"`), or `null` |
| `GET` | `/api/memories?conversation_id=...` | Session | List session-wide and chat-specific memories |
| `POST` | `/api/memories` | Session | Create a recruiter memory note |
| `PUT` | `/api/memories/{id}` | Session | Edit a recruiter memory note |
| `DELETE` | `/api/memories/{id}` | Session | Delete a recruiter memory note |
| `POST` | `/api/job-match` | Public* | JSON or multipart file JD evaluation (`10 req/min`) |
| `GET` | `/api/resume/download?inline=false` | Public | Download PDF or view inline (`inline=true`) |
| `POST` | `/api/documents/upload` | `X-Admin-Token` | Upload & index verified `.pdf`, `.docx`, `.txt`, `.md` (max 10 MB) |
| `GET` | `/api/documents` | `X-Admin-Token` | List indexed documents and chunk counts |
| `DELETE` | `/api/documents/{document_id}` | `X-Admin-Token` | Delete all ChromaDB chunks for a document |

*\*Rate-limited per client.*

---

## Local Setup & Run (Windows PowerShell)

### 1. Backend Setup

```powershell
cd "D:\chat bot\backend"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Generate a strong random `ADMIN_UPLOAD_TOKEN`:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
```

Update `backend/.env`:

```env
GROQ_API_KEY=your_real_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
DATABASE_URL=sqlite:///./recruitment_assistant.db
CHROMA_PATH=./chroma_db
ADMIN_UPLOAD_TOKEN=paste_your_generated_random_token
FRONTEND_ORIGIN=http://localhost:5173
RESUME_PATH=./knowledge_base/resume/latest_resume.pdf
RATE_LIMIT_CHAT_PER_MINUTE=20
```

Place your verified resume PDF at:

```text
backend/knowledge_base/resume/latest_resume.pdf
```

Start the FastAPI server:

```powershell
.\.venv\Scripts\uvicorn.exe main:app --reload
```

- API Health: `http://127.0.0.1:8000/api/health`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

### 2. Index Your Resume (and Optional Extra Verified Docs)

Using Swagger UI (`/docs`) → `POST /api/documents/upload`, pass your `X-Admin-Token`, choose `category` (e.g. `resume`, `profile`, `projects`), and upload `latest_resume.pdf` (plus any extra verified notes like LinkedIn URL, location, availability, or certifications).

Verify indexing at `GET /api/knowledge/status`, or evaluate retrieval interactively:

```powershell
.\.venv\Scripts\python.exe test_rag.py
```

### 3. Frontend Setup

Open a second PowerShell terminal:

```powershell
cd "D:\chat bot\frontend"
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

For a production build and lint check:

```powershell
npm run build
npm run lint
```

---

## Security & Privacy Checklist

- Never commit `.env`, `*.db`, `chroma_db/`, `uploads/`, or personal resume PDFs (all excluded in [.gitignore](.gitignore)).
- Keep `.env.example` strictly placeholder-only. If an API key is ever shared or placed in an example file, rotate it immediately in the Groq console.
- Always set a strong random `ADMIN_UPLOAD_TOKEN`; admin endpoints intentionally return `503` if left as a default placeholder.
- Note that the sliding-window rate limiter is in-memory (single worker). For multi-worker production hosting, back it with Redis.

---

## Deployment Overview

- **Backend (Render / Railway / Fly.io):**
  - Root directory: `backend`
  - Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
  - Set all `.env` variables in the host dashboard, set `FRONTEND_ORIGIN` to your deployed frontend URL, and mount persistent storage for `chroma_db/`, `uploads/`, and your SQLite DB (or switch `DATABASE_URL` to PostgreSQL).
- **Frontend (Vercel / Netlify):**
  - Root directory: `frontend`
  - Build command: `npm run build`, output directory: `dist`
  - Set `VITE_API_URL=https://your-backend-domain`
  - *Cross-origin cookie note:* If frontend and backend sit on different root domains, configure a reverse proxy/rewrite for `/api/*` on the frontend domain so `HttpOnly; SameSite=Lax` cookies stay first-party in all browsers.

---

## Troubleshooting

- **`404 model_not_found` from Groq:** List models currently enabled for your key:
  ```powershell
  .\.venv\Scripts\python.exe -c "from app.ai.llm import get_groq_client; [print(m.id) for m in sorted(get_groq_client().models.list().data, key=lambda x: x.id)]"
  ```
  Then update `GROQ_MODEL` in `backend/.env`.
- **`404 Resume is not available yet`:** Ensure the file is named `latest_resume.pdf` (not `latest_resume.pdf.pdf`) inside `backend/knowledge_base/resume/`.
- **Assistant returns fallback for normal resume questions:** Check `GET /api/knowledge/status` (`total_chunks > 0`), inspect chunk distances using `test_rag.py`, and calibrate `max_distance` in `backend/app/ai/knowledge.py`.
- **`Cannot find native binding` on `npm run build` / `npm run lint` (Windows):** Install missing optional bindings matching your lockfile:
  ```powershell
  npm install --no-save @rolldown/binding-win32-x64-msvc@1.6.0 @oxlint/binding-win32-x64-msvc@1.100.0
  ```
- **`429 Too many requests`:** Default chat limit is `20 req/min` (`10 req/min` for `/api/job-match`); adjust `RATE_LIMIT_CHAT_PER_MINUTE` in `backend/.env` if needed.

---

## Roadmap / Ideas to Extend

- Add a verified `profile_notes.txt` containing LinkedIn URL, GitHub profile URL, current location, availability, preferred roles, and certifications.
- Add hybrid retrieval (vector similarity + BM25 keyword search) for even sharper acronym/metric recall.
- Add automated `pytest` tests for anti-hallucination traps, session isolation, and job-matching regressions.
- Add a Redis-backed rate limiter for multi-worker deployments and upgrade local Node.js to Node 22 LTS.
