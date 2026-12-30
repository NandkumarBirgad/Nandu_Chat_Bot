import re
import secrets
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, Response

from app.core.config import settings


SESSION_COOKIE_NAME = "recruiter_session_id"
_VALID_SESSION_PATTERN = re.compile(r"^[A-Za-z0-9_\-]{32,128}$")
_INSECURE_DEFAULT_TOKENS = {
    "",
    "change-this-long-random-token",
    "replace-with-a-long-random-token",
}

# Sliding-window timestamps: {(bucket, client_key): deque([ts1, ts2, ...])}
_REQUEST_LOG: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def _is_valid_session_id(value: str | None) -> bool:
    return bool(value and _VALID_SESSION_PATTERN.match(value))


def generate_session_id() -> str:
    """Create a cryptographically random 256-bit session token."""
    return secrets.token_urlsafe(32)


def get_session_id_if_present(request: Request) -> str | None:
    """Read an existing valid session ID from cookie or X-Session-Id header."""
    header_token = request.headers.get("x-session-id")
    if _is_valid_session_id(header_token):
        return header_token

    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if _is_valid_session_id(cookie_token):
        return cookie_token

    return None


def attach_session_cookie(response: Response, session_id: str) -> None:
    """Store session ID in an HttpOnly cookie so JavaScript cannot steal it."""
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_id,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 30,  # 30 days
    )


def get_or_create_session(request: Request, response: Response) -> str:
    """Return the caller's session ID, creating and setting one if needed."""
    existing = get_session_id_if_present(request)
    if existing:
        return existing

    new_id = generate_session_id()
    attach_session_cookie(response, new_id)
    return new_id


def verify_admin_token(provided_token: str) -> None:
    """Fail-closed, constant-time admin token verification."""
    configured = settings.admin_upload_token.strip()
    if configured in _INSECURE_DEFAULT_TOKENS:
        raise HTTPException(
            status_code=503,
            detail="Admin uploads are disabled until ADMIN_UPLOAD_TOKEN is configured."
        )

    if not provided_token or not secrets.compare_digest(provided_token, configured):
        raise HTTPException(
            status_code=401,
            detail="Invalid admin token"
        )


def check_rate_limit(
    request: Request,
    bucket: str,
    limit: int | None = None,
    window_seconds: int = 60
) -> None:
    """Simple per-client sliding-window rate limiter to protect Groq quota."""
    max_requests = limit if limit is not None else settings.rate_limit_chat_per_minute
    client_host = request.client.host if request.client else "unknown"
    session_key = get_session_id_if_present(request) or client_host
    key = (bucket, f"{client_host}:{session_key[:16]}")

    now = time.monotonic()
    cutoff = now - window_seconds
    timestamps = _REQUEST_LOG[key]

    while timestamps and timestamps[0] <= cutoff:
        timestamps.popleft()

    if len(timestamps) >= max_requests:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a moment and try again."
        )

    timestamps.append(now)
