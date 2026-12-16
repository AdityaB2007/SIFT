import math
from uuid import UUID

import pytest
from pydantic import ValidationError

from backend.app.schemas import (
    Media,
    Pin,
    PinCreate,
    Point,
    QuickNoteCreate,
    StrokeCreate,
    UserCreate,
    Workspace,
    WorkspaceCreate,
    WorkspaceUpdate,
)

#fixed UUID for testing
MEDIA_ID = UUID("11111111-1111-4111-8111-111111111111")
PIN_ID = UUID("22222222-2222-4222-8222-222222222222")
WORKSPACE_ID = UUID("33333333-3333-4333-8333-333333333333")

#makes sure media takes the correct file type (generic for now)
def test_media_accepts_valid_data():
    media = Media(
        id=MEDIA_ID,
        media_type="image",
        filename="photo.jpg",
        content_type="image/jpeg",
        size_bytes=1024
    )
    assert media.filename == "photo.jpg"

#checks to make sure that a media pin cant be made without a media id attached to it
def test_media_pin_requires_media_id():
    with pytest.raises(ValidationError):
        Pin(
            id=PIN_ID,
            item_type="media",
            x=0,
            y=0,
        )

#makes the test use these note contents in the test
@pytest.mark.parametrize("content", [None, "", " "])
#makes sure that note pins cant be made with empty or blank notes
def test_note_pin_requires_nonempty_content(content):
    with pytest.raises(ValidationError):
        Pin(
            id=PIN_ID,
            item_type="note",
            x=0,
            y=0,
            note_content=content,
        )

#checks what happens when there is an empty workspace with no pins to pick from
#(default behavior)
def test_workspace_without_pins():
    workspace = Workspace(
        id=WORKSPACE_ID,
        name="My workspace",
    )
    assert workspace.pins == []
    assert workspace.strokes == []

#media pin should reject having note content attached
def test_media_pin_rejects_note_content():
    with pytest.raises(ValidationError):
        Pin(
            id=PIN_ID,
            item_type="media",
            x=0,
            y=0,
            media_id=MEDIA_ID,
            note_content="note text here"
        )

#stroke must have at least 2 points
def test_stroke_requires_at_least_two_points():
    with pytest.raises(ValidationError):
        StrokeCreate(
            points=[{"x": 0, "y": 0}],
        )


def test_user_create_normalizes_email_and_trims_username():
    user = UserCreate(
        username="  alice_1  ",
        email="  Alice@Example.COM ",
        password="password123",
    )
    assert user.username == "alice_1"
    assert user.email == "alice@example.com"


@pytest.mark.parametrize("username", ["", "   ", "a", "a\nb"])
def test_user_create_rejects_invalid_username(username):
    with pytest.raises(ValidationError):
        UserCreate(
            username=username,
            email="alice@example.com",
            password="password123",
        )


def test_user_create_rejects_short_password():
    with pytest.raises(ValidationError):
        UserCreate(
            username="alice",
            email="alice@example.com",
            password="short",
        )


def test_workspace_name_trims_and_enforces_bounds():
    created = WorkspaceCreate(name="  Study Board  ")
    assert created.name == "Study Board"

    with pytest.raises(ValidationError):
        WorkspaceCreate(name="   ")

    with pytest.raises(ValidationError):
        WorkspaceUpdate(name="x" * 121)


@pytest.mark.parametrize("bad_value", [math.nan, math.inf, -math.inf])
def test_point_and_pin_reject_non_finite_numbers(bad_value):
    with pytest.raises(ValidationError):
        Point(x=bad_value, y=0)

    with pytest.raises(ValidationError):
        PinCreate(
            item_type="note",
            x=0,
            y=bad_value,
            note_content="Valid note",
        )


@pytest.mark.parametrize("width,height", [(0, 100), (100, -1), (10001, 100)])
def test_pin_rejects_invalid_dimensions(width, height):
    with pytest.raises(ValidationError):
        PinCreate(
            item_type="note",
            note_content="Note",
            width=width,
            height=height,
        )


def test_quick_note_create_allows_empty_and_rejects_oversized():
    empty_note = QuickNoteCreate()
    assert empty_note.text == ""

    with pytest.raises(ValidationError):
        QuickNoteCreate(text="a" * 5001)