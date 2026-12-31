import hashlib
from pathlib import Path

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.ai.document_processor import extract_text
from app.ai.knowledge import add_verified_document, count_chunks
from app.api.routes import router
from app.core.config import settings
from app.database.db import init_db


def _stable_doc_id(filename: str) -> str:
    digest = hashlib.sha256(filename.lower().strip().encode("utf-8")).hexdigest()[:16]
    return f"doc-{digest}"


def _auto_seed_knowledge_base() -> None:
    """
    Re-index verified resume automatically when starting on an ephemeral disk
    (for example, Render free tier restarts/sleeps).
    """
    try:
        if count_chunks() > 0:
            return

        resume_path = Path(settings.resume_path)

        # 1. If local file is missing and RESUME_URL env var is set, fetch it once
        if not resume_path.exists() and settings.resume_url.strip():
            with httpx.Client(follow_redirects=True, timeout=20.0) as client:
                resp = client.get(settings.resume_url.strip())
                resp.raise_for_status()
                data = resp.content
            if not data.startswith(b"%PDF"):
                raise ValueError("RESUME_URL did not return a valid PDF (check sharing permissions)")
            if 0 < len(data) <= 10 * 1024 * 1024:
                resume_path.parent.mkdir(parents=True, exist_ok=True)
                resume_path.write_bytes(data)

        # 2. Index resume PDF if present on disk
        if resume_path.exists():
            text = extract_text(resume_path)
            added = add_verified_document(
                text=text,
                filename=resume_path.name,
                category="resume",
                document_id=_stable_doc_id(resume_path.name),
            )
            print(f"AUTO-SEED: Indexed {added} chunks from {resume_path.name}")
        else:
            print("AUTO-SEED: Knowledge base is empty (no local resume or RESUME_URL set).")
    except Exception as error:
        # Never block server startup or health checks on optional auto-seeding
        print("AUTO-SEED WARNING:", error)


# Create/migrate database tables & seed empty knowledge base if possible
init_db()
_auto_seed_knowledge_base()


# Initialize FastAPI
app = FastAPI(
    title="Nandkumar AI Assistant",
    description="AI-powered personal recruitment assistant",
    version="1.0.0"
)


# Frontend-backend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register API routes
app.include_router(router)


@app.get("/")
def home():
    return {
        "message": "Nandkumar AI Assistant API is running"
    }
