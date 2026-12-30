from groq import Groq

from app.core.config import settings
from app.ai.prompts import SYSTEM_PROMPT, FALLBACK_UNKNOWN_MESSAGE


def get_groq_client():

    if not settings.groq_api_key:

        raise RuntimeError(
            "Groq API key is missing"
        )

    return Groq(
        api_key=settings.groq_api_key
    )


def _build_messages(
    question: str,
    evidence: list,
    history: list | None = None,
    memories: list[str] | None = None,
):

    evidence_text = "\n\n".join(
        f"SOURCE: {item['source']}\n"
        f"CATEGORY: {item['category']}\n"
        f"INFORMATION:\n{item['text']}"
        for item in evidence
    )

    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        }
    ]

    # Add limited conversation history for follow-up context
    for item in (history or [])[-8:]:
        if item["role"] in ("user", "assistant"):
            messages.append({
                "role": item["role"],
                "content": item["content"]
            })

    # Keep recruiter notes strictly separated from verified candidate evidence
    memory_block = ""
    if memories:
        notes = "\n".join(f"- {note}" for note in memories[-10:])
        memory_block = (
            "RECRUITER NOTES / MEMORY "
            "(context about the recruiter ONLY — NOT verified evidence about Nandkumar):\n"
            f"{notes}\n\n"
        )

    messages.append({
        "role": "user",
        "content": (
            f"{memory_block}"
            "VERIFIED INFORMATION:\n"
            f"{evidence_text}\n\n"
            "RECRUITER QUESTION:\n"
            f"{question}\n\n"
            "Answer using only the verified information above. "
            "If information is missing, clearly state that."
        )
    })

    return messages


def answer_with_evidence(
    question: str,
    evidence: list,
    history: list | None = None,
    memories: list[str] | None = None,
):

    if not evidence:
        return FALLBACK_UNKNOWN_MESSAGE

    messages = _build_messages(question, evidence, history, memories)
    client = get_groq_client()

    response = client.chat.completions.create(
        model=settings.groq_model,
        messages=messages,
        temperature=0.1,
        max_completion_tokens=900
    )

    return response.choices[0].message.content or (
        "I could not generate a response."
    )


def stream_answer_with_evidence(
    question: str,
    evidence: list,
    history: list | None = None,
    memories: list[str] | None = None,
):
    """Yield response text chunks from Groq in real time (used by SSE)."""
    if not evidence:
        yield FALLBACK_UNKNOWN_MESSAGE
        return

    messages = _build_messages(question, evidence, history, memories)
    client = get_groq_client()

    stream = client.chat.completions.create(
        model=settings.groq_model,
        messages=messages,
        temperature=0.1,
        max_completion_tokens=900,
        stream=True
    )

    try:
        for chunk in stream:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            content = getattr(delta, "content", None)
            if content:
                yield content
    finally:
        close_fn = getattr(stream, "close", None)
        if callable(close_fn):
            close_fn()
