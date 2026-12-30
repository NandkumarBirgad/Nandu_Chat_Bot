from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    String,
    Text,
    DateTime,
    ForeignKey,
    Integer
)
from sqlalchemy.orm import relationship

from app.database.db import Base


def utcnow():
    return datetime.now(timezone.utc)


class Conversation(Base):

    __tablename__ = "conversations"

    id = Column(String, primary_key=True)

    # Scopes every conversation to a single recruiter browser session
    owner_session_id = Column(
        String,
        nullable=False,
        index=True,
        default=""
    )

    title = Column(
        String,
        default="New conversation"
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utcnow
    )

    updated_at = Column(
        DateTime(timezone=True),
        default=utcnow,
        onupdate=utcnow
    )

    messages = relationship(
        "Message",
        back_populates="conversation",
        cascade="all, delete-orphan"
    )

    memories = relationship(
        "Memory",
        back_populates="conversation",
        cascade="all, delete-orphan"
    )


class Message(Base):

    __tablename__ = "messages"

    id = Column(
        Integer,
        primary_key=True,
        autoincrement=True
    )

    conversation_id = Column(
        String,
        ForeignKey("conversations.id"),
        index=True,
        nullable=False
    )

    role = Column(String, nullable=False)

    content = Column(Text, nullable=False)

    # JSON-encoded list of cited RAG sources for this assistant message
    sources_json = Column(
        Text,
        nullable=False,
        default="[]"
    )

    # Optional recruiter rating: "up", "down", or None
    feedback = Column(
        String,
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        default=utcnow
    )

    conversation = relationship(
        "Conversation",
        back_populates="messages"
    )


class Memory(Base):

    __tablename__ = "memories"

    id = Column(String, primary_key=True)

    owner_session_id = Column(
        String,
        nullable=False,
        index=True
    )

    # Optional: None means session-wide memory for this recruiter
    conversation_id = Column(
        String,
        ForeignKey("conversations.id"),
        nullable=True,
        index=True
    )

    content = Column(Text, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        default=utcnow
    )

    updated_at = Column(
        DateTime(timezone=True),
        default=utcnow,
        onupdate=utcnow
    )

    conversation = relationship(
        "Conversation",
        back_populates="memories"
    )
