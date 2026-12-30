import hashlib
import json
import uuid
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.ai.document_processor import extract_text
from app.ai.job_matching import evaluate_job_description
from app.ai.knowledge import (
    add_verified_document,
    count_chunks,
    delete_document,
    list_documents,
)
from app.ai.llm import stream_answer_with_evidence
from app.core.config import settings
from app.core.security import (
    attach_session_cookie,
    check_rate_limit,
    generate_session_id,
    get_or_create_session,
    get_session_id_if_present,
    verify_admin_token,
)
from app.database.db import get_db
from app.database.models import Conversation, Memory, Message, utcnow
from app.schemas.chat import (
    ChatRequest,
    ChatResponse,
    FeedbackRequest,
    MemoryCreateRequest,
    MemoryUpdateRequest,
)
from app.services.chat_service import (
    chat,
    deserialize_sources,
    get_conversation_for_session,
    prepare_chat_turn,
    save_assistant_message,
    serialize_memory,
)


router = APIRouter(prefix="/api", tags=["Recruitment Assistant"])


def _sse_event(event_name: str, payload: dict) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"


def _stable_document_id(filename: str) -> str:
    digest = hashlib.sha256(filename.lower().strip().encode("utf-8")).hexdigest()[:16]
    return f"doc-{digest}"


# --------------------------------------------------
# 1. HEALTH CHECK
# --------------------------------------------------

@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "message": "Nandkumar AI Assistant backend is running"
    }


# --------------------------------------------------
# 2. CHAT API (Standard Non-Streaming)
# --------------------------------------------------

@router.post("/chat", response_model=ChatResponse)
def chat_endpoint(
    payload: ChatRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    check_rate_limit(request, bucket="chat")
    session_id = get_or_create_session(request, response)

    try:
        conversation_id, message_id, answer, sources, saved_memory = chat(
            db=db,
            owner_session_id=session_id,
            question=payload.question,
            conversation_id=payload.conversation_id,
            regenerate=payload.regenerate,
        )
        return {
            "conversation_id": conversation_id,
            "message_id": message_id,
            "answer": answer,
            "sources": sources,
            "saved_memory": saved_memory,
        }
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        print("CHAT ERROR:", error)
        raise HTTPException(
            status_code=500,
            detail="Unable to process your question right now."
        )


# --------------------------------------------------
# 3. CHAT STREAM API (SSE Real-Time Streaming)
# --------------------------------------------------

@router.post("/chat/stream")
def chat_stream_endpoint(
    payload: ChatRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    check_rate_limit(request, bucket="chat")
    existing_session = get_session_id_if_present(request)
    session_id = existing_session or generate_session_id()

    try:
        turn = prepare_chat_turn(
            db=db,
            owner_session_id=session_id,
            question=payload.question,
            conversation_id=payload.conversation_id,
            regenerate=payload.regenerate,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        print("CHAT STREAM PREP ERROR:", error)
        raise HTTPException(
            status_code=500,
            detail="Unable to process your question right now."
        )

    conversation = turn["conversation"]
    sources = turn["sources"]
    saved_memory = turn["saved_memory"]

    def event_generator():
        yield _sse_event(
            "meta",
            {
                "conversation_id": conversation.id,
                "title": conversation.title,
                "sources": sources,
                "saved_memory": saved_memory,
            },
        )

        collected: list[str] = []
        completed = False

        try:
            if turn["direct_answer"] is not None:
                text = turn["direct_answer"]
                collected.append(text)
                yield _sse_event("token", {"text": text})
            else:
                for token in stream_answer_with_evidence(
                    turn["question"],
                    turn["evidence"],
                    turn["history"],
                    turn["memories"],
                ):
                    collected.append(token)
                    yield _sse_event("token", {"text": token})

            completed = True
        except GeneratorExit:
            # Client cancelled/stopped streaming cleanly
            return
        except Exception as error:
            print("CHAT STREAM ERROR:", error)
            yield _sse_event(
                "error",
                {"detail": "Unable to finish generating the response."}
            )
            return

        if completed:
            full_answer = "".join(collected) or "I could not generate a response."
            saved_msg = save_assistant_message(
                db=db,
                conversation=conversation,
                answer=full_answer,
                sources=sources,
            )
            yield _sse_event(
                "done",
                {
                    "conversation_id": conversation.id,
                    "message_id": saved_msg.id,
                    "title": conversation.title,
                    "sources": sources,
                },
            )

    streaming_response = StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
    if not existing_session:
        attach_session_cookie(streaming_response, session_id)
    return streaming_response


# --------------------------------------------------
# 4. CONVERSATIONS (Session-Isolated + Search)
# --------------------------------------------------

@router.get("/conversations")
def get_conversations(
    request: Request,
    q: str = Query(default="", max_length=200),
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        return []

    query = db.query(Conversation).filter(
        Conversation.owner_session_id == session_id
    )

    search_term = q.strip()
    if search_term:
        like_term = f"%{search_term}%"
        matching_ids = (
            db.query(Message.conversation_id)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .filter(
                Conversation.owner_session_id == session_id,
                Message.content.ilike(like_term)
            )
            .distinct()
        )
        query = query.filter(
            or_(
                Conversation.title.ilike(like_term),
                Conversation.id.in_(matching_ids)
            )
        )

    conversations = (
        query.order_by(Conversation.updated_at.desc(), Conversation.created_at.desc())
        .all()
    )

    return [
        {
            "id": conv.id,
            "title": conv.title,
            "created_at": conv.created_at,
            "updated_at": conv.updated_at or conv.created_at,
        }
        for conv in conversations
    ]


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: str,
    request: Request,
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        raise HTTPException(status_code=404, detail="Conversation not found")

    conversation = get_conversation_for_session(db, session_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    messages = (
        db.query(Message)
        .filter(Message.conversation_id == conversation.id)
        .order_by(Message.id.asc())
        .all()
    )

    return {
        "id": conversation.id,
        "title": conversation.title,
        "messages": [
            {
                "id": msg.id,
                "role": msg.role,
                "content": msg.content,
                "sources": deserialize_sources(msg.sources_json),
                "feedback": msg.feedback,
                "created_at": msg.created_at,
            }
            for msg in messages
        ],
    }


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    request: Request,
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        raise HTTPException(status_code=404, detail="Conversation not found")

    conversation = get_conversation_for_session(db, session_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")

    db.delete(conversation)
    db.commit()
    return {"message": "Conversation deleted successfully"}


@router.delete("/conversations")
def clear_all_conversations(
    request: Request,
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        return {"deleted": 0}

    conversations = (
        db.query(Conversation)
        .filter(Conversation.owner_session_id == session_id)
        .all()
    )
    count = len(conversations)
    for conv in conversations:
        db.delete(conv)
    db.commit()
    return {"deleted": count}


# --------------------------------------------------
# 5. MESSAGE FEEDBACK (Thumbs Up / Down)
# --------------------------------------------------

@router.post("/messages/{message_id}/feedback")
def set_message_feedback(
    message_id: int,
    payload: FeedbackRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        raise HTTPException(status_code=404, detail="Message not found")

    message = (
        db.query(Message)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .filter(
            Message.id == message_id,
            Conversation.owner_session_id == session_id,
        )
        .first()
    )
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")

    message.feedback = payload.feedback
    db.commit()
    return {"message_id": message.id, "feedback": message.feedback}


# --------------------------------------------------
# 6. SAVED MEMORIES (Persistent, Session-Isolated, CRUD)
# --------------------------------------------------

@router.get("/memories")
def list_memories(
    request: Request,
    conversation_id: str | None = Query(default=None),
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        return []

    query = db.query(Memory).filter(Memory.owner_session_id == session_id)
    if conversation_id:
        query = query.filter(
            or_(
                Memory.conversation_id == conversation_id,
                Memory.conversation_id.is_(None),
            )
        )

    rows = query.order_by(Memory.updated_at.desc()).all()
    return [serialize_memory(row) for row in rows]


@router.post("/memories")
def create_memory(
    payload: MemoryCreateRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db)
):
    session_id = get_or_create_session(request, response)

    conv_id = payload.conversation_id
    if conv_id:
        if not get_conversation_for_session(db, session_id, conv_id):
            raise HTTPException(status_code=404, detail="Conversation not found")

    memory = Memory(
        id=str(uuid.uuid4()),
        owner_session_id=session_id,
        conversation_id=conv_id,
        content=payload.content.strip(),
    )
    db.add(memory)
    db.commit()
    db.refresh(memory)
    return serialize_memory(memory)


@router.put("/memories/{memory_id}")
def update_memory(
    memory_id: str,
    payload: MemoryUpdateRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        raise HTTPException(status_code=404, detail="Memory not found")

    memory = (
        db.query(Memory)
        .filter(
            Memory.id == memory_id,
            Memory.owner_session_id == session_id,
        )
        .first()
    )
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")

    memory.content = payload.content.strip()
    memory.updated_at = utcnow()
    db.commit()
    db.refresh(memory)
    return serialize_memory(memory)


@router.delete("/memories/{memory_id}")
def delete_memory(
    memory_id: str,
    request: Request,
    db: Session = Depends(get_db)
):
    session_id = get_session_id_if_present(request)
    if not session_id:
        raise HTTPException(status_code=404, detail="Memory not found")

    memory = (
        db.query(Memory)
        .filter(
            Memory.id == memory_id,
            Memory.owner_session_id == session_id,
        )
        .first()
    )
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")

    db.delete(memory)
    db.commit()
    return {"message": "Memory deleted successfully"}


# --------------------------------------------------
# 7. VERIFIED DOCUMENT MANAGEMENT (Admin-Protected)
# --------------------------------------------------

@router.post("/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    category: str = Form("profile"),
    document_id: str | None = Form(None),
    x_admin_token: str = Header(default="")
):
    verify_admin_token(x_admin_token)

    allowed_extensions = {".pdf", ".docx", ".txt", ".md"}
    original_name = file.filename or "uploaded.txt"
    extension = Path(original_name).suffix.lower()

    if extension not in allowed_extensions:
        raise HTTPException(status_code=400, detail="Unsupported file format")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File size must be below 10 MB")

    upload_dir = Path("uploads")
    upload_dir.mkdir(exist_ok=True)
    safe_filename = f"{uuid.uuid4()}{extension}"
    file_path = upload_dir / safe_filename
    file_path.write_bytes(content)

    resolved_doc_id = (document_id or "").strip() or _stable_document_id(original_name)

    try:
        extracted_text = extract_text(file_path)
        chunk_count = add_verified_document(
            text=extracted_text,
            filename=original_name,
            category=category,
            document_id=resolved_doc_id,
        )

        # Keep downloadable resume PDF in sync when uploading a verified resume
        resume_updated = False
        if category.strip().lower() == "resume" and extension == ".pdf":
            resume_path = Path(settings.resume_path)
            resume_path.parent.mkdir(parents=True, exist_ok=True)
            resume_path.write_bytes(content)
            resume_updated = True

        return {
            "message": "Document uploaded successfully",
            "document_id": resolved_doc_id,
            "filename": original_name,
            "chunks_created": chunk_count,
            "total_chunks": count_chunks(),
            "resume_updated": resume_updated,
        }
    except Exception as error:
        file_path.unlink(missing_ok=True)
        print("DOCUMENT UPLOAD ERROR:", error)
        raise HTTPException(status_code=400, detail="Could not process this document")


@router.get("/documents")
def get_documents(x_admin_token: str = Header(default="")):
    verify_admin_token(x_admin_token)
    return {"documents": list_documents()}


@router.delete("/documents/{document_id}")
def remove_document(
    document_id: str,
    x_admin_token: str = Header(default="")
):
    verify_admin_token(x_admin_token)
    removed = delete_document(document_id)
    if removed == 0:
        raise HTTPException(status_code=404, detail="Document not found")
    return {
        "message": "Document deleted successfully",
        "removed_chunks": removed,
        "total_chunks": count_chunks(),
    }


# --------------------------------------------------
# 8. RESUME DOWNLOAD / VIEW IN NEW TAB
# --------------------------------------------------

@router.get("/resume/download")
def download_resume(inline: bool = Query(default=False)):
    resume_path = Path(settings.resume_path)
    if not resume_path.exists():
        raise HTTPException(status_code=404, detail="Resume is not available yet")

    disposition = "inline" if inline else "attachment"
    return FileResponse(
        path=resume_path,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'{disposition}; filename="Nandkumar_Birgad_Resume.pdf"'
        },
    )


# --------------------------------------------------
# 9. EXPLAINABLE JOB DESCRIPTION MATCHING
# --------------------------------------------------

@router.post("/job-match")
async def job_match(request: Request):
    check_rate_limit(request, bucket="job-match", limit=10)

    content_type = (request.headers.get("content-type") or "").lower()
    jd_text = ""

    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_text = form.get("job_description")
        if isinstance(raw_text, str):
            jd_text = raw_text.strip()

        uploaded = form.get("file")
        if uploaded is not None and hasattr(uploaded, "read") and getattr(uploaded, "filename", ""):
            allowed_extensions = {".pdf", ".docx", ".txt", ".md"}
            ext = Path(uploaded.filename).suffix.lower()
            if ext not in allowed_extensions:
                raise HTTPException(
                    status_code=400,
                    detail="Unsupported file format. Use PDF, DOCX, TXT, or MD."
                )
            data = await uploaded.read()
            if len(data) == 0:
                raise HTTPException(status_code=400, detail="Uploaded file is empty")
            if len(data) > 5 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="Job description file must be below 5 MB")

            temp_dir = Path("uploads")
            temp_dir.mkdir(exist_ok=True)
            temp_path = temp_dir / f"jd-{uuid.uuid4()}{ext}"
            temp_path.write_bytes(data)
            try:
                extracted = extract_text(temp_path).strip()
            except Exception as error:
                print("JD EXTRACT ERROR:", error)
                raise HTTPException(status_code=400, detail="Could not read this job description file")
            finally:
                temp_path.unlink(missing_ok=True)

            jd_text = f"{jd_text}\n\n{extracted}".strip() if jd_text else extracted
    else:
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid JSON request body")
        if isinstance(body, dict) and isinstance(body.get("job_description"), str):
            jd_text = body["job_description"].strip()

    if len(jd_text) < 20:
        raise HTTPException(
            status_code=400,
            detail="Please provide a job description with at least 20 characters."
        )
    if len(jd_text) > 15000:
        raise HTTPException(
            status_code=400,
            detail="Job description must be under 15,000 characters."
        )

    try:
        return evaluate_job_description(jd_text)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        print("JOB MATCH ERROR:", error)
        raise HTTPException(
            status_code=500,
            detail="Unable to evaluate job description right now."
        )


# --------------------------------------------------
# 10. KNOWLEDGE BASE STATUS
# --------------------------------------------------

@router.get("/knowledge/status")
def knowledge_status():
    docs = list_documents()
    return {
        "total_chunks": count_chunks(),
        "documents_count": len(docs),
        "status": "available",
    }
