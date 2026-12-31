import json
import re
import uuid

from sqlalchemy.orm import Session

from app.database.models import Conversation, Memory, Message, utcnow
from app.ai.knowledge import retrieve
from app.ai.llm import answer_with_evidence


_REMEMBER_PATTERN = re.compile(
    r"^(?:please\s+)?remember(?:\s+that|\s*:|\s+this\s*:?)?\s+(.+)$",
    re.IGNORECASE | re.DOTALL
)

_GREETING_PATTERN = re.compile(
    r"^(?:hi+|hello+|hey+|hlo|namaste|good\s+(?:morning|afternoon|evening)|yo)[\s!.?]*$",
    re.IGNORECASE
)

_THANKS_PATTERN = re.compile(
    r"^(?:thanks?|thank\s+you(?:\s+so\s+much)?|thx|ok(?:ay)?|got\s+it|great|awesome|cool|bye|goodbye)[\s!.?]*$",
    re.IGNORECASE
)

_IDENTITY_PATTERN = re.compile(
    r"^(?:who\s+are\s+you|what\s+(?:can\s+you\s+do|is\s+this)|help)[\s!.?]*$",
    re.IGNORECASE
)

_OVERVIEW_PATTERN = re.compile(
    r"\b(?:background|about\s+(?:him|nandkumar|yourself)|introduce|overview|summary|profile|why\s+should\s+we\s+hire)\b",
    re.IGNORECASE
)


def maybe_direct_small_talk(question: str) -> str | None:
    """Reply naturally to pure greetings, thanks, or assistant-identity questions."""
    text = question.strip()
    if _GREETING_PATTERN.match(text):
        return (
            "Hello! I'm Nandkumar's AI Assistant. "
            "I can answer questions about his **education, technical skills, internship experience, "
            "and projects** using only verified information — or help match a **Job Description**.\n\n"
            "What would you like to know about Nandkumar?"
        )
    if _IDENTITY_PATTERN.match(text):
        return (
            "I'm Nandkumar Laxman Birgad's personal AI recruitment assistant. "
            "Ask me about his skills, education, internship, projects, or resume — "
            "I only answer from verified documents and never fabricate details."
        )
    if _THANKS_PATTERN.match(text):
        return (
            "You're welcome! Let me know if you'd like to explore Nandkumar's projects, "
            "match a Job Description, or download his resume."
        )
    return None


def serialize_memory(memory: Memory) -> dict:
    return {
        "id": memory.id,
        "conversation_id": memory.conversation_id,
        "content": memory.content,
        "created_at": memory.created_at.isoformat() if memory.created_at else None,
        "updated_at": memory.updated_at.isoformat() if memory.updated_at else None,
    }


def serialize_sources(sources: list[dict]) -> str:
    return json.dumps(sources)


def deserialize_sources(sources_json: str | None) -> list[dict]:
    if not sources_json:
        return []
    try:
        parsed = json.loads(sources_json)
        return parsed if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        return []


def maybe_extract_memory_command(question: str) -> str | None:
    """Detect explicit 'Remember ...' instructions (ignoring questions ending with '?')."""
    text = question.strip()
    if text.endswith("?"):
        return None
    match = _REMEMBER_PATTERN.match(text)
    if not match:
        return None
    note = match.group(1).strip()
    if len(note) < 3:
        return None
    return note[:1000]


def get_conversation_for_session(
    db: Session,
    owner_session_id: str,
    conversation_id: str
) -> Conversation | None:
    return (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.owner_session_id == owner_session_id
        )
        .first()
    )


def get_or_create_conversation(
    db: Session,
    owner_session_id: str,
    conversation_id: str | None = None
) -> Conversation:

    conversation = None

    if conversation_id:
        conversation = get_conversation_for_session(
            db,
            owner_session_id,
            conversation_id
        )

    if conversation is None:
        conversation = Conversation(
            id=str(uuid.uuid4()),
            owner_session_id=owner_session_id
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)

    return conversation


def get_relevant_memories(
    db: Session,
    owner_session_id: str,
    conversation_id: str
) -> list[str]:
    """Return session-wide memories + memories tied to this conversation only."""
    rows = (
        db.query(Memory)
        .filter(
            Memory.owner_session_id == owner_session_id,
            (Memory.conversation_id == conversation_id)
            | (Memory.conversation_id.is_(None))
        )
        .order_by(Memory.updated_at.asc())
        .all()
    )
    return [row.content for row in rows]


def save_assistant_message(
    db: Session,
    conversation: Conversation,
    answer: str,
    sources: list[dict]
) -> Message:
    message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=answer,
        sources_json=serialize_sources(sources)
    )
    db.add(message)
    conversation.updated_at = utcnow()
    db.commit()
    db.refresh(message)
    return message


def prepare_chat_turn(
    db: Session,
    owner_session_id: str,
    question: str,
    conversation_id: str | None = None,
    regenerate: bool = False
) -> dict:
    """Prepare conversation state, history, memories, and RAG evidence."""
    conversation = get_or_create_conversation(
        db,
        owner_session_id,
        conversation_id
    )

    effective_question = question.strip()

    if regenerate:
        last_msg = (
            db.query(Message)
            .filter(Message.conversation_id == conversation.id)
            .order_by(Message.id.desc())
            .first()
        )
        if last_msg and last_msg.role == "assistant":
            db.delete(last_msg)
            db.commit()

        last_user = (
            db.query(Message)
            .filter(
                Message.conversation_id == conversation.id,
                Message.role == "user"
            )
            .order_by(Message.id.desc())
            .first()
        )
        if not last_user:
            raise ValueError("No previous user message found to regenerate.")
        effective_question = last_user.content

        # Exclude the current user message from history so it isn't duplicated
        previous_messages = (
            db.query(Message)
            .filter(
                Message.conversation_id == conversation.id,
                Message.id < last_user.id
            )
            .order_by(Message.id.desc())
            .limit(8)
            .all()
        )
    else:
        previous_messages = (
            db.query(Message)
            .filter(Message.conversation_id == conversation.id)
            .order_by(Message.id.desc())
            .limit(8)
            .all()
        )

    previous_messages.reverse()
    history = [
        {"role": msg.role, "content": msg.content}
        for msg in previous_messages
    ]

    if not regenerate:
        db.add(Message(
            conversation_id=conversation.id,
            role="user",
            content=effective_question
        ))
        if conversation.title == "New conversation":
            conversation.title = effective_question[:70]
        conversation.updated_at = utcnow()
        db.commit()

    # Handle pure greetings / small talk naturally without wasting a RAG/Groq call
    if not regenerate:
        direct_reply = maybe_direct_small_talk(effective_question)
        if direct_reply is not None:
            return {
                "conversation": conversation,
                "question": effective_question,
                "history": history,
                "memories": [],
                "evidence": [],
                "sources": [],
                "saved_memory": None,
                "direct_answer": direct_reply,
            }

    # Handle explicit "Remember ..." command directly without wasting a RAG/Groq call
    if not regenerate:
        note = maybe_extract_memory_command(effective_question)
        if note:
            memory = Memory(
                id=str(uuid.uuid4()),
                owner_session_id=owner_session_id,
                conversation_id=conversation.id,
                content=note
            )
            db.add(memory)
            db.commit()
            db.refresh(memory)
            return {
                "conversation": conversation,
                "question": effective_question,
                "history": history,
                "memories": [],
                "evidence": [],
                "sources": [],
                "saved_memory": serialize_memory(memory),
                "direct_answer": (
                    "Got it — I've saved this note for our conversation "
                    "(you can view, edit, or delete it in **Saved Memories**):\n\n"
                    f"> {note}"
                ),
            }

    memories = get_relevant_memories(db, owner_session_id, conversation.id)

    # Broad overview/background questions need context across all resume sections
    if _OVERVIEW_PATTERN.search(effective_question):
        evidence = retrieve(
            f"{effective_question} education skills work experience internship projects",
            top_k=8,
            max_distance=0.95,
        )
    else:
        evidence = retrieve(effective_question)
    sources = [
        {
            "source": item["source"],
            "category": item["category"],
            "chunk_index": item["chunk_index"],
            "distance": round(item["distance"], 3),
        }
        for item in evidence
    ]

    return {
        "conversation": conversation,
        "question": effective_question,
        "history": history,
        "memories": memories,
        "evidence": evidence,
        "sources": sources,
        "saved_memory": None,
        "direct_answer": None,
    }


def chat(
    db: Session,
    owner_session_id: str,
    question: str,
    conversation_id: str | None = None,
    regenerate: bool = False
) -> tuple[str, int, str, list[dict], dict | None]:

    turn = prepare_chat_turn(
        db=db,
        owner_session_id=owner_session_id,
        question=question,
        conversation_id=conversation_id,
        regenerate=regenerate
    )

    if turn["direct_answer"] is not None:
        answer = turn["direct_answer"]
    else:
        answer = answer_with_evidence(
            turn["question"],
            turn["evidence"],
            turn["history"],
            turn["memories"]
        )

    saved_msg = save_assistant_message(
        db=db,
        conversation=turn["conversation"],
        answer=answer,
        sources=turn["sources"]
    )

    return (
        turn["conversation"].id,
        saved_msg.id,
        answer,
        turn["sources"],
        turn["saved_memory"]
    )
