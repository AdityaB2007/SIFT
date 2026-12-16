from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from psycopg.errors import ForeignKeyViolation

from backend.app.auth import get_current_user
from backend.app.schemas import (
    Pin,
    PinCreate,
    PinUpdate,
    Stroke,
    StrokeCreate,
    UserResponse,
    Workspace,
    WorkspaceCreate,
    WorkspaceSummary,
    WorkspaceUpdate,
)
from backend.app.workspaces import (
    create_pin,
    create_stroke,
    create_workspace,
    delete_pin,
    delete_stroke,
    delete_workspace,
    get_workspace,
    get_workspaces,
    update_pin,
    update_workspace,
)

router = APIRouter(tags=["workspaces"])


@router.post("/workspaces", response_model=Workspace, status_code=201)
def create_workspace_endpoint(
    workspace: WorkspaceCreate,
    current_user: UserResponse = Depends(get_current_user),
):
    name_cleaned = workspace.name.strip()
    if not name_cleaned:
        raise HTTPException(status_code=400, detail="Workspace name cannot be blank.")
    return create_workspace(current_user.id, name_cleaned)


@router.get("/workspaces", response_model=list[WorkspaceSummary])
def get_workspaces_endpoint(current_user: UserResponse = Depends(get_current_user)):
    return get_workspaces(current_user.id)


@router.get("/workspaces/{workspace_id}", response_model=Workspace)
def get_workspace_endpoint(
    workspace_id: UUID,
    current_user: UserResponse = Depends(get_current_user),
):
    workspace = get_workspace(workspace_id, current_user.id)
    if workspace is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return workspace


@router.patch("/workspaces/{workspace_id}", response_model=WorkspaceSummary)
def update_workspace_endpoint(
    workspace_id: UUID,
    update: WorkspaceUpdate,
    current_user: UserResponse = Depends(get_current_user),
):
    name_cleaned = update.name.strip()
    if not name_cleaned:
        raise HTTPException(status_code=400, detail="Workspace name cannot be blank.")
    updated = update_workspace(workspace_id, current_user.id, name_cleaned)
    if updated is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return updated


@router.delete("/workspaces/{workspace_id}")
def delete_workspace_endpoint(
    workspace_id: UUID,
    current_user: UserResponse = Depends(get_current_user),
):
    deleted = delete_workspace(workspace_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return {"message": "Workspace deleted successfully."}


@router.post("/workspaces/{workspace_id}/pins", response_model=Pin, status_code=201)
def create_pin_endpoint(
    workspace_id: UUID,
    pin: PinCreate,
    current_user: UserResponse = Depends(get_current_user),
):
    try:
        created = create_pin(workspace_id, current_user.id, pin)
    except ForeignKeyViolation:
        raise HTTPException(status_code=404, detail="Media not found.")
    if created is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return created


@router.patch("/pins/{pin_id}", response_model=Pin)
def update_pin_endpoint(
    pin_id: UUID,
    update: PinUpdate,
    current_user: UserResponse = Depends(get_current_user),
):
    try:
        updated = update_pin(pin_id, current_user.id, update)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ForeignKeyViolation:
        raise HTTPException(status_code=404, detail="Media not found.")
    if updated is None:
        raise HTTPException(status_code=404, detail="Pin not found.")
    return updated


@router.delete("/pins/{pin_id}")
def delete_pin_endpoint(
    pin_id: UUID,
    current_user: UserResponse = Depends(get_current_user),
):
    deleted = delete_pin(pin_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Pin not found.")
    return {"message": "Pin deleted successfully."}


@router.post("/workspaces/{workspace_id}/strokes", response_model=Stroke, status_code=201)
def create_stroke_endpoint(
    workspace_id: UUID,
    stroke: StrokeCreate,
    current_user: UserResponse = Depends(get_current_user),
):
    created = create_stroke(workspace_id, current_user.id, stroke)
    if created is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return created


@router.delete("/strokes/{stroke_id}")
def delete_stroke_endpoint(
    stroke_id: UUID,
    current_user: UserResponse = Depends(get_current_user),
):
    deleted = delete_stroke(stroke_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Stroke not found.")
    return {"message": "Stroke deleted successfully."}
