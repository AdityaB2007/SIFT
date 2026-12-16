from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile

from backend.app.auth import get_current_user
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
from backend.app.schemas import Media, UserResponse

router = APIRouter(tags=["media"])


@router.post("/media", response_model=Media, status_code=201)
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


@router.get("/media", response_model=list[Media])
def get_all_media_endpoint(_current_user: UserResponse = Depends(get_current_user)):
    return get_all_media()


@router.get("/media/{media_id}")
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


@router.delete("/media/{media_id}")
def delete_media_endpoint(
    media_id: UUID,
    _current_user: UserResponse = Depends(get_current_user),
):
    deleted = delete_media(media_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Media not found.")
    return {"message": "Media deleted successfully."}


@router.post("/media/{media_id}/ocr")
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
