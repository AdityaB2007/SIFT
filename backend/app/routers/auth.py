from fastapi import APIRouter, Depends, HTTPException
from psycopg.errors import UniqueViolation

from backend.app.auth import TokenResponse, create_access_token, get_current_user
from backend.app.schemas import (
    PasswordChange,
    UserCreate,
    UserLogin,
    UserProfileUpdate,
    UserResponse,
)
from backend.app.users import (
    authenticate_user,
    create_user,
    update_user_password,
    update_user_profile,
)

router = APIRouter(tags=["auth"])


@router.post("/register", response_model=UserResponse, status_code=201)
def register_user(user: UserCreate):
    try:
        return create_user(user)
    except UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="Username or email address already in use. Please try a different one.",
        )


@router.post("/login", response_model=TokenResponse)
def login_user_endpoint(credentials: UserLogin):
    user = authenticate_user(credentials.identifier, credentials.password)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid username/email or password.",
        )
    access_token = create_access_token(user.id)
    return TokenResponse(access_token=access_token, user=user)


@router.get("/users/me", response_model=UserResponse)
def get_current_user_endpoint(current_user: UserResponse = Depends(get_current_user)):
    return current_user


@router.patch("/users/me", response_model=UserResponse)
def update_user_profile_endpoint(
    update: UserProfileUpdate,
    current_user: UserResponse = Depends(get_current_user),
):
    if update.username is None and update.email is None:
        raise HTTPException(
            status_code=400,
            detail="Provide at least a username or an email address to update.",
        )
    if update.username is not None and not update.username.strip():
        raise HTTPException(
            status_code=400,
            detail="Username cannot be blank. Please enter a valid username.",
        )
    try:
        updated_user = update_user_profile(current_user.id, update)
    except UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="This username or email is already taken.",
        )
    if updated_user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found.",
        )
    return updated_user


@router.put("/users/me/password")
def update_user_password_endpoint(
    payload: PasswordChange,
    current_user: UserResponse = Depends(get_current_user),
):
    updated = update_user_password(
        current_user.id,
        payload.curr_password,
        payload.new_password,
    )
    if not updated:
        raise HTTPException(
            status_code=401,
            detail="Current password is incorrect.",
        )
    return {"message": "Password updated successfully."}
