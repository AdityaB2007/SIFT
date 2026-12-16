from uuid import UUID

from pwdlib import PasswordHash

from backend.app.database import db_cursor
from backend.app.schemas import (
    PasswordChange,
    UserCreate,
    UserLogin,
    UserProfileUpdate,
    UserResponse,
)

password_hasher = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return password_hasher.verify(password, hashed_password)


# Precomputed hash prevents timing-based username/email enumeration during login.
_DUMMY_PASSWORD_HASH = hash_password("sift-dummy-timing-guard")


def create_user(user: UserCreate) -> UserResponse:
    cleaned_username = user.username.strip()
    normalized_email = str(user.email).strip().lower()
    hashed_password = hash_password(user.password)
    with db_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO users (username, email, password_hash)
            VALUES (%s, %s, %s)
            RETURNING id, username, email
            """,
            (cleaned_username, normalized_email, hashed_password),
        )
        # retrieve the returned row
        row = cursor.fetchone()
        if row is None:
            raise RuntimeError("Unable to create user.")
        return UserResponse(id=row[0], username=row[1], email=row[2])


def get_user_by_id(user_id: UUID) -> UserResponse | None:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT id, username, email
            FROM users
            WHERE id = %s
            """,
            (user_id,),
        )
        row = cursor.fetchone()
        if row is None:
            return None
        return UserResponse(id=row[0], username=row[1], email=row[2])


def authenticate_user(identifier: str, password: str) -> UserResponse | None:
    cleaned_identifier = identifier.strip()
    if not cleaned_identifier:
        verify_password(password, _DUMMY_PASSWORD_HASH)
        return None
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT id, username, email, password_hash
            FROM users
            WHERE username = %s OR LOWER(email) = LOWER(%s)
            """,
            (cleaned_identifier, cleaned_identifier),
        )
        row = cursor.fetchone()
        if row is None:
            verify_password(password, _DUMMY_PASSWORD_HASH)
            return None
        if not verify_password(password, row[3]):
            return None
        return UserResponse(id=row[0], username=row[1], email=row[2])


def update_user_profile(user_id: UUID, update: UserProfileUpdate) -> UserResponse | None:
    cleaned_username = update.username.strip() if update.username is not None else None
    normalized_email = (
        str(update.email).strip().lower() if update.email is not None else None
    )
    with db_cursor() as cursor:
        cursor.execute(
            """
            UPDATE users
            SET username = COALESCE(%s, username),
                email = COALESCE(%s, email)
            WHERE id = %s
            RETURNING id, username, email
            """,
            (cleaned_username, normalized_email, user_id),
        )
        row = cursor.fetchone()
        if row is None:
            return None
        return UserResponse(id=row[0], username=row[1], email=row[2])


def update_user_password(user_id: UUID, curr_password: str, new_password: str) -> bool:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT password_hash
            FROM users
            WHERE id = %s
            """,
            (user_id,),
        )
        row = cursor.fetchone()
        if row is None or not verify_password(curr_password, row[0]):
            return False
        new_hash_password = hash_password(new_password)
        cursor.execute(
            """
            UPDATE users
            SET password_hash = %s
            WHERE id = %s
            """,
            (new_hash_password, user_id),
        )
        return True