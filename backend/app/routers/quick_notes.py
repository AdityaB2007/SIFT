from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from backend.app.auth import get_current_user
from backend.app.quick_notes import (
    create_quick_note,
    delete_quick_note,
    get_quick_notes,
    update_quick_note,
)
from backend.app.schemas import QuickNote, QuickNoteCreate, QuickNoteUpdate, UserResponse

router = APIRouter(tags=["quick-notes"])


@router.post(
    "/workspaces/{workspace_id}/quick-notes",
    response_model=QuickNote,
    status_code=201,
)
def create_quick_note_endpoint(
    workspace_id: UUID,
    note: QuickNoteCreate,
    current_user: UserResponse = Depends(get_current_user),
):
    created = create_quick_note(workspace_id, current_user.id, note.text)
    if created is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return created


@router.get("/workspaces/{workspace_id}/quick-notes", response_model=list[QuickNote])
def get_quick_notes_endpoint(
    workspace_id: UUID,
    current_user: UserResponse = Depends(get_current_user),
):
    notes = get_quick_notes(workspace_id, current_user.id)
    if notes is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return notes


@router.put("/quick-notes/{note_id}", response_model=QuickNote)
def update_quick_note_endpoint(
    note_id: int,
    update: QuickNoteUpdate,
    current_user: UserResponse = Depends(get_current_user),
):
    note = update_quick_note(note_id, current_user.id, update.text)
    if note is None:
        raise HTTPException(status_code=404, detail="Quick Note not found.")
    return note


@router.delete("/quick-notes/{note_id}")
def delete_quick_note_endpoint(
    note_id: int,
    current_user: UserResponse = Depends(get_current_user),
):
    deleted = delete_quick_note(note_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Quick Note not found.")
    return {"message": "Quick Note deleted successfully."}
