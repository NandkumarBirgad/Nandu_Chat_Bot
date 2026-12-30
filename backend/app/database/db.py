from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings


connect_args = {}

if settings.database_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}


engine = create_engine(
    settings.database_url,
    connect_args=connect_args
)


SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False
)


Base = declarative_base()


def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


def _ensure_sqlite_columns():
    """Lightweight schema migration for existing local SQLite databases."""
    if not settings.database_url.startswith("sqlite"):
        return

    expected_columns = {
        "conversations": {
            "owner_session_id": "TEXT NOT NULL DEFAULT ''",
            "updated_at": "DATETIME",
        },
        "messages": {
            "sources_json": "TEXT NOT NULL DEFAULT '[]'",
            "feedback": "TEXT",
        },
    }

    with engine.begin() as conn:
        for table_name, columns in expected_columns.items():
            rows = conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            existing = {row[1] for row in rows}
            for col_name, col_type in columns.items():
                if col_name not in existing:
                    conn.execute(
                        text(
                            f"ALTER TABLE {table_name} "
                            f"ADD COLUMN {col_name} {col_type}"
                        )
                    )


def init_db():
    # Ensure all ORM models are imported before creating tables
    from app.database import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _ensure_sqlite_columns()
