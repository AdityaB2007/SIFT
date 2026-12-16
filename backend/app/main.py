import logging
import os

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import psycopg

from backend.app.routers import (
    auth_router,
    media_router,
    quick_notes_router,
    workspaces_router,
)

# load env variables
load_dotenv()

logger = logging.getLogger(__name__)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def _get_cors_origins() -> list[str]:
    raw_origins = os.getenv("CORS_ORIGINS", "")
    parsed = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
    return parsed or DEFAULT_CORS_ORIGINS


# start fastapi (backend) application
app = FastAPI(title="SIFT API")


@app.exception_handler(psycopg.OperationalError)
def handle_db_operational_error(_request: Request, exc: psycopg.OperationalError):
    logger.warning("Database connection error: %s", exc)
    return JSONResponse(
        status_code=503,
        content={"detail": "Database is temporarily unavailable. Please try again later."},
    )


@app.exception_handler(psycopg.Error)
def handle_db_error(_request: Request, exc: psycopg.Error):
    logger.exception("Unhandled database error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "A database error occurred. Please try again."},
    )


# middleware call
app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1):\d+$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"message": "SIFT's backend is running!"}


@app.get("/health")
def health_check():
    return {"status": "ok"}


app.include_router(auth_router)
app.include_router(workspaces_router)
app.include_router(quick_notes_router)
app.include_router(media_router)
