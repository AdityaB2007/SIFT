from uuid import UUID

from backend.app.database import get_db_connection
from backend.app.schemas import QuickNote, QuickNoteCreate, QuickNoteUpdate

def create_quick_note(workspace_id: UUID, user_id: UUID, text: str) -> QuickNote | None:
    with get_db_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM workspaces WHERE id = %s AND user_id = %s",
                (workspace_id, user_id,)
            )
            if cursor.fetchone() is None:
                return None
            cursor.execute(
                """
                INSERT INTO quick_notes (workspace_id, text)
                VALUES (%s, %s)
                RETURNING id, text;
                """,
                (workspace_id, text)
            )
            row = cursor.fetchone()
            if row is None:
                raise RuntimeError("quicknote unable to be created")
            return QuickNote(id=row[0], text=row[1])

def get_quick_notes(workspace_id: UUID, user_id: UUID) -> list[QuickNote]:
    with get_db_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT quick_notes.id, quick_notes.text
                FROM quick_notes
                JOIN workspaces ON workspaces.id = quick_notes.workspace_id
                WHERE quick_notes.workspace_id = %s AND workspaces.user_id = %s
                ORDER BY quick_notes.created_at ASC;
                """,
                (workspace_id, user_id)
            )
            return [QuickNote(id=row[0], text=row[1]) for row in cursor.fetchall()]

def update_quick_note(note_id: int, user_id: UUID, text: str) -> QuickNote | None:
    with get_db_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE quick_notes
                SET text = %s, updated_at = CURRENT_TIMESTAMP
                FROM workspaces
                WHERE quick_notes.workspace_id = workspaces.id
                    AND quick_notes.id = %s AND workspaces.user_id = %s
                RETURNING quick_notes.id, quick_notes.text;
                """,
                (text, note_id, user_id)
            )
            row = cursor.fetchone()
            if row is None:
                return None
            return QuickNote(id=row[0], text=row[1])

def delete_quick_note(note_id: int, user_id: UUID) -> bool:
    with get_db_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                DELETE FROM quick_notes
                USING workspaces
                WHERE quick_notes.workspace_id = workspaces.id
                    AND quick_notes.id = %s AND workspaces.user_id = %s
                RETURNING quick_notes.id;
                """,
                (note_id, user_id)
            )
            return cursor.fetchone() is not None