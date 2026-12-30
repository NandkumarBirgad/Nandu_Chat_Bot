from typing import Literal

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):

    question: str = Field(
        min_length=1,
        max_length=5000
    )

    conversation_id: str | None = None

    regenerate: bool = False


class ChatResponse(BaseModel):

    conversation_id: str

    message_id: int

    answer: str

    sources: list[dict]

    saved_memory: dict | None = None


class FeedbackRequest(BaseModel):

    feedback: Literal["up", "down"] | None = None


class MemoryCreateRequest(BaseModel):

    content: str = Field(
        min_length=1,
        max_length=1000
    )

    conversation_id: str | None = None


class MemoryUpdateRequest(BaseModel):

    content: str = Field(
        min_length=1,
        max_length=1000
    )
