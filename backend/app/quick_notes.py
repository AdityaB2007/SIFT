from uuid import UUID

from backend.app.database import db_cursor
from backend.app.schemas import QuickNote, QuickNoteCreate, QuickNoteUpdate


def _touch_workspace(cursor, workspace_id: UUID) -> None:
    cursor.execute(
        """
        UPDATE workspaces
        SET updated_at = CURRENT_TIMESTAMP
        WHERE id = %s
        """,
        (workspace_id,),
    )


def create_quick_note(
    workspace_id: UUID, user_id: UUID, text: str
) -> QuickNote | None:
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT id FROM workspaces WHERE id = %s AND user_id = %s",
            (workspace_id, user_id),
        )
        if cursor.fetchone() is None:
            return None
        cursor.execute(
            """
            INSERT INTO quick_notes (workspace_id, text)
            VALUES (%s, %s)
            RETURNING id, text;
            """,
            (workspace_id, text),
        )
        row = cursor.fetchone()
        if row is None:
            raise RuntimeError("Quick Note unable to be created.")
        _touch_workspace(cursor, workspace_id)
        return QuickNote(id=row[0], text=row[1])


def get_quick_notes(workspace_id: UUID, user_id: UUID) -> list[QuickNote] | None:
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT id FROM workspaces WHERE id = %s AND user_id = %s",
            (workspace_id, user_id),
        )
        if cursor.fetchone() is None:
            return None
        cursor.execute(
            """
            SELECT id, text
            FROM quick_notes
            WHERE workspace_id = %s
            ORDER BY created_at ASC, id ASC;
            """,
            (workspace_id,),
        )
        return [QuickNote(id=row[0], text=row[1]) for row in cursor.fetchall()]


def update_quick_note(
    note_id: int, user_id: UUID, text: str
) -> QuickNote | None:
    with db_cursor() as cursor:
        cursor.execute(
            """
            UPDATE quick_notes
            SET text = %s, updated_at = CURRENT_TIMESTAMP
            FROM workspaces
            WHERE quick_notes.workspace_id = workspaces.id
              AND quick_notes.id = %s AND workspaces.user_id = %s
            RETURNING quick_notes.id, quick_notes.text, quick_notes.workspace_id;
            """,
            (text, note_id, user_id),
        )
        row = cursor.fetchone()
        if row is None:
            return None
        _touch_workspace(cursor, row[2])
        return QuickNote(id=row[0], text=row[1])


def delete_quick_note(note_id: int, user_id: UUID) -> bool:
    with db_cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM quick_notes
            USING workspaces
            WHERE quick_notes.workspace_id = workspaces.id
              AND quick_notes.id = %s AND workspaces.user_id = %s
            RETURNING quick_notes.workspace_id;
            """,
            (note_id, user_id),
        )
        deleted_row = cursor.fetchone()
        if deleted_row is None:
            return False
        _touch_workspace(cursor, deleted_row[0])
        return True