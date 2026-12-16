from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


def _strip_and_validate_username(value: object) -> object:
    if not isinstance(value, str):
        return value
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Username cannot be blank.")
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in cleaned):
        raise ValueError("Username contains invalid control characters.")
    return cleaned


def _normalize_email(value: object) -> object:
    if not isinstance(value, str):
        return value
    return value.strip().lower()


def _validate_pin_item_type(
    item_type: Literal["media", "note"],
    media_id: UUID | None,
    note_content: str | None,
) -> None:
    if item_type == "media":
        if media_id is None:
            raise ValueError("media id needed")
        if note_content is not None:
            raise ValueError("media pins cannot have note content")
    elif item_type == "note":
        if not note_content or not note_content.strip():
            raise ValueError("note content needed")
        if media_id is not None:
            raise ValueError("note pins cannot have media ids")


# a class for media with an id that is either an image or file of text to be added in a pin
class Media(BaseModel):
    id: UUID
    media_type: Literal["image", "document"]
    filename: str
    content_type: str
    size_bytes: int = Field(ge=0)


# important that pins are placed on a board or in tray
# uploaded files use id while text notes use content
class Pin(BaseModel):
    id: UUID
    item_type: Literal["media", "note"]
    x: float = Field(allow_inf_nan=False)
    y: float = Field(allow_inf_nan=False)
    media_id: UUID | None = None
    note_content: str | None = Field(default=None, max_length=10000)
    placed: bool = False
    width: float = Field(default=185, gt=0, le=10000, allow_inf_nan=False)
    height: float = Field(default=130, gt=0, le=10000, allow_inf_nan=False)

    # this forces media pins to have only an id and for note pins to only have nonempty content
    @model_validator(mode="after")
    def check_item_type(self):
        _validate_pin_item_type(self.item_type, self.media_id, self.note_content)
        return self


class Point(BaseModel):
    x: float = Field(allow_inf_nan=False)
    y: float = Field(allow_inf_nan=False)


class StrokeCreate(BaseModel):
    points: list[Point] = Field(min_length=2, max_length=5000)


class Stroke(BaseModel):
    id: UUID
    points: list[Point]


# a class for a workspace that has a name, id, and consists of pins in a list
class Workspace(BaseModel):
    id: UUID
    name: str
    pins: list[Pin] = Field(default_factory=list)
    strokes: list[Stroke] = Field(default_factory=list)


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Workspace name cannot be blank.")
        return cleaned


class WorkspaceUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Workspace name cannot be blank.")
        return cleaned


class WorkspaceSummary(BaseModel):
    id: UUID
    name: str  # this is used by the GET endpoint in /workspaces to list boards without having to load every single pin


class PinCreate(BaseModel):
    item_type: Literal["media", "note"]
    x: float = Field(default=0, allow_inf_nan=False)
    y: float = Field(default=0, allow_inf_nan=False)
    placed: bool = False
    width: float = Field(default=185, gt=0, le=10000, allow_inf_nan=False)
    height: float = Field(default=130, gt=0, le=10000, allow_inf_nan=False)
    media_id: UUID | None = None
    note_content: str | None = Field(default=None, max_length=10000)

    # this is the same rule applied as on Pin (see above)
    # ensures that media cannot have note content
    # also, notes cannot have media id values
    @model_validator(mode="after")
    def check_item_type(self):
        _validate_pin_item_type(self.item_type, self.media_id, self.note_content)
        return self


# allows the PATCH endpoint in /pins to handle dragging, board-tray toggling, and persistent edits
class PinUpdate(BaseModel):
    item_type: Literal["media", "note"] | None = None
    x: float | None = Field(default=None, allow_inf_nan=False)
    y: float | None = Field(default=None, allow_inf_nan=False)
    placed: bool | None = None
    width: float | None = Field(default=None, gt=0, le=10000, allow_inf_nan=False)
    height: float | None = Field(default=None, gt=0, le=10000, allow_inf_nan=False)
    media_id: UUID | None = None
    note_content: str | None = Field(default=None, max_length=10000)


class UserCreate(BaseModel):
    username: str = Field(min_length=2, max_length=50)
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=6, max_length=128)

    @field_validator("username", mode="before")
    @classmethod
    def clean_username(cls, value: object) -> object:
        return _strip_and_validate_username(value)

    @field_validator("email", mode="before")
    @classmethod
    def clean_email(cls, value: object) -> object:
        return _normalize_email(value)


# this model represents the data the user sends when logging in
class UserLogin(BaseModel):
    identifier: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("identifier", mode="before")
    @classmethod
    def clean_identifier(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Username or email is required.")
        return cleaned


# this model represents the secure information sent back
# IMPORTANT: this information does not include password_hash
class UserResponse(BaseModel):
    id: UUID
    username: str
    email: str


class UserProfileUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=2, max_length=50)
    email: EmailStr | None = Field(default=None, max_length=255)

    @field_validator("username", mode="before")
    @classmethod
    def clean_username(cls, value: object) -> object:
        if value is None:
            return None
        return _strip_and_validate_username(value)

    @field_validator("email", mode="before")
    @classmethod
    def clean_email(cls, value: object) -> object:
        if value is None:
            return None
        return _normalize_email(value)


class PasswordChange(BaseModel):
    curr_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


class QuickNote(BaseModel):
    id: int
    text: str


class QuickNoteCreate(BaseModel):
    text: str = Field(default="", max_length=5000)


class QuickNoteUpdate(BaseModel):
    text: str = Field(max_length=5000)