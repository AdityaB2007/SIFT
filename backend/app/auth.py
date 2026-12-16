from datetime import datetime, timedelta, timezone
import os
from uuid import UUID

from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from pydantic import BaseModel

from backend.app.users import UserResponse, get_user_by_id

load_dotenv()

JWT_ALGORITHM = "HS256"
DEFAULT_JWT_EXPIRE_MINUTES = 1440

bearer_scheme = HTTPBearer()


def get_jwt_expire_minutes() -> int:
    raw_value = os.getenv("JWT_EXPIRE_MINUTES")
    if not raw_value:
        return DEFAULT_JWT_EXPIRE_MINUTES
    try:
        minutes = int(raw_value)
    except ValueError as exc:
        raise HTTPException(
            status_code=500,
            detail="JWT expiration setting is invalid.",
        ) from exc
    if minutes <= 0:
        raise HTTPException(
            status_code=500,
            detail="JWT expiration setting must be positive.",
        )
    return minutes


def get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET_KEY")
    if not secret:
        raise HTTPException(status_code=500, detail="JWT secret key is not configured.")
    return secret


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


def create_access_token(user_id: UUID) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=get_jwt_expire_minutes())
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> UserResponse:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        subject = payload.get("sub")
        if not subject:
            raise HTTPException(status_code=401, detail="Invalid authentication token.")
        user_id = UUID(subject)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Authentication token has expired.")
    except (jwt.InvalidTokenError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid authentication token.")
    user = get_user_by_id(user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="User not found.")
    return user