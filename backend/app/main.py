import logging
from uuid import UUID

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import psycopg
from psycopg.errors import ForeignKeyViolation, UniqueViolation
from backend.app.schemas import (
    UserCreate,
    Media,
    Workspace,
    WorkspaceCreate,
    WorkspaceUpdate,
    WorkspaceSummary,
    Pin,
    PinCreate,
    PinUpdate,
    Stroke,
    StrokeCreate
)

from backend.app.users import (
    create_user,
    UserResponse,
    UserLogin,
    UserProfileUpdate,
    PasswordChange,
    authenticate_user,
    update_user_profile,
    update_user_password
)

from backend.app.media import (
    MAX_MEDIA_SIZE_BYTES,
    classify_media_type,
    delete_media,
    get_all_media,
    get_media,
    sanitize_filename,
    save_media,
)
from backend.app.ocr import extract_text
from backend.app.quick_notes import (
    QuickNote,
    QuickNoteCreate,
    QuickNoteUpdate,
    create_quick_note,
    get_quick_notes,
    update_quick_note,
    delete_quick_note
)

from backend.app.workspaces import (
    create_workspace,
    get_workspaces,
    get_workspace,
    update_workspace,
    delete_workspace,
    create_pin,
    update_pin,
    delete_pin,
    create_stroke,
    delete_stroke
)

from backend.app.auth import TokenResponse, create_access_token, get_current_user

# load env variables
load_dotenv()

logger = logging.getLogger(__name__)

# start fastapi (backend) application
app = FastAPI()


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
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1):\d+$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

# fastapi endpoint
@app.get("/")
def root():
    return {"message": "SIFT's backend is running!"}


@app.get("/health")
def health_check():
    return {"status": "ok"}

# media endpoints
@app.post("/media", response_model=Media, status_code=201)
async def upload_media_endpoint(
    file: UploadFile = File(...),
    _current_user: UserResponse = Depends(get_current_user),
):
    filename = sanitize_filename(file.filename)
    content_type = (file.content_type or "application/octet-stream").split(";", 1)[0].strip().lower()
    media_type = classify_media_type(content_type)
    if media_type is None:
        await file.close()
        raise HTTPException(status_code=415, detail="Unsupported file type.")
    try:
        file_data = await file.read(MAX_MEDIA_SIZE_BYTES + 1)
    finally:
        await file.close()
    if not file_data:
        raise HTTPException(status_code=400, detail="Uploaded file cannot be empty.")
    if len(file_data) > MAX_MEDIA_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 15 MB upload limit.")
    return save_media(
        media_type=media_type,
        filename=filename,
        content_type=content_type,
        file_data=file_data,
    )

@app.get("/media", response_model=list[Media])
def get_all_media_endpoint(_current_user: UserResponse = Depends(get_current_user)):
    return get_all_media()

@app.get("/media/{media_id}")
def get_media_endpoint(media_id: UUID):
    media = get_media(media_id)
    if media is None:
        raise HTTPException(status_code=404, detail="Media not found.")
    return Response(
        content=media.file_data,
        media_type=media.content_type,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=3600",
        },
    )

@app.delete("/media/{media_id}")
def delete_media_endpoint(media_id: UUID, _current_user: UserResponse = Depends(get_current_user)):
    deleted = delete_media(media_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Media not found.")
    return {"message": "Media deleted successfully."}

# ocr endpoint
@app.post("/media/{media_id}/ocr")
async def extract_text_endpoint(
    media_id: UUID,
    _current_user: UserResponse = Depends(get_current_user),
):
    media = get_media(media_id)
    if media is None:
        raise HTTPException(status_code=404, detail="Media not found.")
    content_type = media.content_type.split(";", 1)[0].strip().lower()
    if not (content_type.startswith("image/") or content_type == "application/pdf"):
        raise HTTPException(
            status_code=415,
            detail="OCR is only supported for images and PDFs. Please choose an appropriate file and try again.",
        )
    extracted_text = await extract_text(
        file_data=media.file_data,
        filename=media.filename,
        content_type=media.content_type,
    )
    return {
        "media_id": str(media_id),
        "filename": media.filename,
        "extracted_text": extracted_text,
    }

# workspace endpoints
@app.post("/workspaces", response_model=Workspace, status_code=201)
def create_workspace_endpoint(workspace: WorkspaceCreate, current_user: UserResponse = Depends(get_current_user)):
    name_cleaned = workspace.name.strip()
    if not name_cleaned:
        raise HTTPException(status_code=400, detail="Workspace name cannot be blank.")
    return create_workspace(current_user.id, name_cleaned)

@app.get("/workspaces", response_model=list[WorkspaceSummary])
def get_workspaces_endpoint(current_user: UserResponse = Depends(get_current_user)):
    return get_workspaces(current_user.id)

@app.get("/workspaces/{workspace_id}", response_model=Workspace)
def get_workspace_endpoint(workspace_id: UUID, current_user: UserResponse = Depends(get_current_user)):
    workspace = get_workspace(workspace_id, current_user.id)
    if workspace is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return workspace

@app.patch("/workspaces/{workspace_id}", response_model=WorkspaceSummary)
def update_workspace_endpoint(workspace_id: UUID, update: WorkspaceUpdate, current_user: UserResponse = Depends(get_current_user)):
    name_cleaned = update.name.strip()
    if not name_cleaned:
        raise HTTPException(status_code=400, detail="Workspace name cannot be blank.")
    updated = update_workspace(workspace_id, current_user.id, name_cleaned)
    if updated is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return updated

@app.delete("/workspaces/{workspace_id}")
def delete_workspace_endpoint(workspace_id: UUID, current_user: UserResponse = Depends(get_current_user)):
    deleted = delete_workspace(workspace_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return {"message": "Workspace deleted successfully."}

# pin endpoints
@app.post("/workspaces/{workspace_id}/pins", response_model=Pin, status_code=201)
def create_pin_endpoint(workspace_id: UUID, pin: PinCreate, current_user: UserResponse = Depends(get_current_user)):
    try:
        created = create_pin(workspace_id, current_user.id, pin)
    except ForeignKeyViolation:
        raise HTTPException(status_code=404, detail="Media not found.")
    if created is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return created

@app.patch("/pins/{pin_id}", response_model=Pin)
def update_pin_endpoint(pin_id: UUID, update: PinUpdate, current_user: UserResponse = Depends(get_current_user)):
    try:
        updated = update_pin(pin_id, current_user.id, update)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except ForeignKeyViolation:
        raise HTTPException(status_code=404, detail="Media not found.")
    if updated is None:
        raise HTTPException(status_code=404, detail="Pin not found.")
    return updated

@app.delete("/pins/{pin_id}")
def delete_pin_endpoint(pin_id: UUID, current_user: UserResponse = Depends(get_current_user)):
    deleted = delete_pin(pin_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Pin not found.")
    return {"message": "Pin deleted successfully."}

# drawing endpoints
@app.post("/workspaces/{workspace_id}/strokes", response_model=Stroke, status_code=201)
def create_stroke_endpoint(workspace_id: UUID, stroke: StrokeCreate, current_user: UserResponse = Depends(get_current_user)):
    created = create_stroke(workspace_id, current_user.id, stroke)
    if created is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return created

@app.delete("/strokes/{stroke_id}")
def delete_stroke_endpoint(stroke_id: UUID, current_user: UserResponse = Depends(get_current_user)):
    deleted = delete_stroke(stroke_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Stroke not found.")
    return {"message": "Stroke deleted successfully."}

#registration
@app.post("/register", response_model=UserResponse, status_code=201)
def register_user(user: UserCreate):
    try:
        return create_user(user)
    except UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="Username or email address already in use. Please try a different one."
        )

# user auth endpoints
@app.post("/login", response_model=TokenResponse)
def login_user_endpoint(credentials: UserLogin):
    user = authenticate_user(credentials.identifier, credentials.password)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid username/email or password.",
        )
    access_token = create_access_token(user.id)
    return TokenResponse(access_token=access_token, user=user)

@app.get("/users/me", response_model=UserResponse)
def get_current_user_endpoint(current_user: UserResponse = Depends(get_current_user)):
    return current_user

@app.patch("/users/me", response_model=UserResponse)
def update_user_profile_endpoint(update: UserProfileUpdate, current_user: UserResponse = Depends(get_current_user)):
    # make sure at least one field (username or email address) is provided by client
    if update.username is None and update.email is None:
        raise HTTPException(
            status_code=400,
            detail="Provide at least a username or an email address to update.",
        )
    if update.username is not None and not update.username.strip():  # possible edge case (blank or whitespace-only names)
        raise HTTPException(
            status_code=400,
            detail="Username cannot be blank. Please enter a valid username.",
        )
    try:
        updated_user = update_user_profile(current_user.id, update)
    except UniqueViolation:  # do not allow duplicate usernames or email addresses
        raise HTTPException(
            status_code=409,
            detail="This username or email is already taken.",
        )
    # check for nonexistent users
    if updated_user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found.",
        )
    return updated_user

@app.put("/users/me/password")
def update_user_password_endpoint(payload: PasswordChange, current_user: UserResponse = Depends(get_current_user)):
    updated = update_user_password(current_user.id, payload.curr_password, payload.new_password)
    if not updated:
        raise HTTPException(
            status_code=401,
            detail="Current password is incorrect.",
        )
    return {"message": "Password updated successfully."}

# quick note endpoints
@app.post("/workspaces/{workspace_id}/quick-notes", response_model=QuickNote, status_code=201)
def create_quick_note_endpoint(workspace_id: UUID, note: QuickNoteCreate, current_user: UserResponse = Depends(get_current_user)):
    created = create_quick_note(workspace_id, current_user.id, note.text)
    if created is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return created

@app.get("/workspaces/{workspace_id}/quick-notes", response_model=list[QuickNote])
def get_quick_notes_endpoint(workspace_id: UUID, current_user: UserResponse = Depends(get_current_user)):
    notes = get_quick_notes(workspace_id, current_user.id)
    if notes is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return notes

@app.put("/quick-notes/{note_id}", response_model=QuickNote)
def update_quick_note_endpoint(note_id: int, update: QuickNoteUpdate, current_user: UserResponse = Depends(get_current_user)):
    note = update_quick_note(note_id, current_user.id, update.text)
    if note is None:
        raise HTTPException(status_code=404, detail="Quick Note not found.")
    return note

@app.delete("/quick-notes/{note_id}")
def delete_quick_note_endpoint(note_id: int, current_user: UserResponse = Depends(get_current_user)):
    deleted = delete_quick_note(note_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Quick Note not found.")
    return {"message": "Quick Note deleted successfully."}