from backend.app.routers.auth import router as auth_router
from backend.app.routers.media import router as media_router
from backend.app.routers.quick_notes import router as quick_notes_router
from backend.app.routers.workspaces import router as workspaces_router

__all__ = [
    "auth_router",
    "media_router",
    "quick_notes_router",
    "workspaces_router",
]
