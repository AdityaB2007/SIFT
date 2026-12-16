from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from backend.app.database import db_cursor
from backend.app.schemas import Media

MediaType = Literal["image", "document"]

MAX_MEDIA_SIZE_BYTES = 15 * 1024 * 1024
ALLOWED_DOCUMENT_TYPES = frozenset(
    {
        "application/pdf",
        "text/plain",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }
)


def sanitize_filename(filename: str | None) -> str:
    if not filename:
        return "unnamed"
    base = filename.replace("\\", "/").rsplit("/", 1)[-1]
    cleaned = "".join(ch for ch in base if ord(ch) >= 32 and ord(ch) != 127).strip()
    if not cleaned or cleaned in {".", ".."}:
        return "unnamed"
    if len(cleaned) > 255:
        if "." in cleaned[1:]:
            stem, ext = cleaned.rsplit(".", 1)
            ext = f".{ext[:32]}"
            cleaned = f"{stem[: 255 - len(ext)]}{ext}"
        else:
            cleaned = cleaned[:255]
    return cleaned


def classify_media_type(content_type: str | None) -> MediaType | None:
    normalized = (content_type or "").split(";", 1)[0].strip().lower()
    if normalized.startswith("image/"):
        return "image"
    if normalized in ALLOWED_DOCUMENT_TYPES:
        return "document"
    return None


@dataclass(frozen=True)
class StoredMedia:
    filename: str
    content_type: str
    file_data: bytes


def save_media(
    media_type: MediaType, filename: str, content_type: str, file_data: bytes
) -> Media:
    with db_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO media (media_type, filename, content_type, file_data)
            VALUES (%s, %s, %s, %s)
            RETURNING id, media_type, filename, content_type, octet_length(file_data) as size_bytes;
            """,
            (media_type, filename, content_type, file_data),
        )
        row = cursor.fetchone()
        if row is None:
            raise RuntimeError("Unable to save media record to the database.")
        return Media(
            id=row[0],
            media_type=row[1],
            filename=row[2],
            content_type=row[3],
            size_bytes=row[4],
        )


def get_media(media_id: UUID) -> StoredMedia | None:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT filename, content_type, file_data
            FROM media
            WHERE id = %s;
            """,
            (media_id,),
        )
        row = cursor.fetchone()
        if row is None:
            return None
        return StoredMedia(
            filename=row[0],
            content_type=row[1],
            file_data=row[2],
        )


def get_all_media() -> list[Media]:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT id, media_type, filename, content_type, octet_length(file_data)
            FROM media
            ORDER BY created_at DESC;
            """
        )
        rows = cursor.fetchall()
        return [
            Media(
                id=row[0],
                media_type=row[1],
                filename=row[2],
                content_type=row[3],
                size_bytes=row[4],
            )
            for row in rows
        ]


# Remove media pins referencing this file first so deleting media never leaves
# orphaned pins with (item_type='media', media_id=NULL), then delete the media row.
def delete_media(media_id: UUID) -> bool:
    with db_cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM pins
            WHERE item_type = 'media' AND media_id = %s
            RETURNING workspace_id
            """,
            (media_id,),
        )
        affected_workspaces = list({row[0] for row in cursor.fetchall()})
        if affected_workspaces:
            cursor.execute(
                """
                UPDATE workspaces
                SET updated_at = CURRENT_TIMESTAMP
                WHERE id = ANY(%s)
                """,
                (affected_workspaces,),
            )
        cursor.execute(
            """
            DELETE FROM media
            WHERE id = %s
            RETURNING id
            """,
            (media_id,),
        )
        return cursor.fetchone() is not None