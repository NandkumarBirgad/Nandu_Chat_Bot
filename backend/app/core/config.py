from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):

    groq_api_key: str = ""

    groq_model: str = "openai/gpt-oss-120b"

    database_url: str = "sqlite:///./recruitment_assistant.db"

    chroma_path: str = "./chroma_db"

    admin_upload_token: str = "change-this-long-random-token"

    frontend_origin: str = "http://localhost:5173"

    resume_path: str = "./knowledge_base/resume/latest_resume.pdf"

    # Optional direct PDF URL (e.g. set only on Render) to auto-seed on cold start
    resume_url: str = ""

    rate_limit_chat_per_minute: int = 20

    @property
    def allowed_origins(self) -> list[str]:
        origins = [
            origin.strip().rstrip("/")
            for origin in self.frontend_origin.split(",")
            if origin.strip()
        ]
        # Always allow Vite's IPv4 loopback alias during local dev
        if "http://localhost:5173" in origins and "http://127.0.0.1:5173" not in origins:
            origins.append("http://127.0.0.1:5173")
        return origins

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore"
    )


settings = Settings()