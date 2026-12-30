from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings

from app.database.db import init_db

from app.api.routes import router


# Create/migrate database tables
init_db()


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