from uuid import UUID

from fastapi.testclient import TestClient
import httpx
import pytest

from backend.app.auth import get_current_user
from backend.app.main import app
from backend.app.media import MAX_MEDIA_SIZE_BYTES, StoredMedia, sanitize_filename
from backend.app.routers import media as media_router
from backend.app.routers import quick_notes as quick_notes_router
from backend.app.routers import workspaces as workspaces_router
from backend.app.schemas import Media, UserResponse

# instead of setting up live server for sift all the time,
# we can use a test client to simulate http requests

client = TestClient(app)

TEST_USER = UserResponse(
    id=UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
    username="tester",
    email="tester@example.com",
)
SAMPLE_UUID = UUID("11111111-1111-4111-8111-111111111111")


@pytest.fixture
def authed_client():
    app.dependency_overrides[get_current_user] = lambda: TEST_USER
    try:
        yield client
    finally:
        app.dependency_overrides.clear()


# check to see that api is alive
def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {
        "message": "SIFT's backend is running!"  # expected welcome msg
    }


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


# requests not authenticated blocked from workspaces
def test_workspaces_requires_auth():
    response = client.get("/workspaces")
    assert response.status_code in (401, 403)
    # if 401 unauthorized, if 403 forbidden


# requests not authenticated blocked from workspaces
def test_create_workspace_requires_auth():
    response = client.post("/workspaces", json={
        "name": "Test Board"
    })
    assert response.status_code in (401, 403)


def test_media_endpoints_require_auth():
    assert client.get("/media").status_code in (401, 403)
    assert client.post(
        "/media",
        files={"file": ("note.txt", b"hello", "text/plain")},
    ).status_code in (401, 403)
    assert client.post(f"/media/{SAMPLE_UUID}/ocr").status_code in (401, 403)


# catch for bad email formats
def test_register_rejects_invalid_email():
    response = client.post("/register", json={
        "username": "tester",
        "email": "not-an-email",
        "password": "password123"
    })
    # if 422 unprocessable entity
    assert response.status_code == 422


def test_media_upload_rejects_unsupported_type(authed_client):
    response = authed_client.post(
        "/media",
        files={"file": ("script.exe", b"binary", "application/x-msdownload")},
    )
    assert response.status_code == 415


def test_media_upload_rejects_empty_file(authed_client):
    response = authed_client.post(
        "/media",
        files={"file": ("empty.txt", b"", "text/plain")},
    )
    assert response.status_code == 400


def test_media_upload_rejects_oversized_file(authed_client):
    oversized = b"x" * (MAX_MEDIA_SIZE_BYTES + 1)
    response = authed_client.post(
        "/media",
        files={"file": ("big.txt", oversized, "text/plain")},
    )
    assert response.status_code == 413


def test_media_upload_sanitizes_filename(authed_client, monkeypatch):
    captured = {}

    def fake_save_media(*, media_type, filename, content_type, file_data):
        captured["media_type"] = media_type
        captured["filename"] = filename
        captured["content_type"] = content_type
        captured["size"] = len(file_data)
        return Media(
            id=SAMPLE_UUID,
            media_type=media_type,
            filename=filename,
            content_type=content_type,
            size_bytes=len(file_data),
        )

    monkeypatch.setattr(media_router, "save_media", fake_save_media)
    response = authed_client.post(
        "/media",
        files={"file": ("../../folder/photo.png", b"png-bytes", "image/png")},
    )
    assert response.status_code == 201
    assert captured["filename"] == "photo.png"
    assert response.json()["filename"] == "photo.png"
    assert sanitize_filename("..\\..\\evil\x00photo.png") == "evilphoto.png"


def test_get_media_sets_security_and_cache_headers(monkeypatch):
    monkeypatch.setattr(
        media_router,
        "get_media",
        lambda _media_id: StoredMedia(
            filename="photo.png",
            content_type="image/png",
            file_data=b"png-bytes",
        ),
    )
    response = client.get(f"/media/{SAMPLE_UUID}")
    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "max-age=3600" in response.headers["cache-control"]


def test_create_workspace_rejects_blank_name(authed_client):
    response = authed_client.post("/workspaces", json={"name": "   "})
    assert response.status_code == 422


def test_get_quick_notes_returns_404_when_workspace_missing(authed_client, monkeypatch):
    monkeypatch.setattr(quick_notes_router, "get_quick_notes", lambda _wid, _uid: None)
    response = authed_client.get(f"/workspaces/{SAMPLE_UUID}/quick-notes")
    assert response.status_code == 404


def test_delete_stroke_returns_clean_message(authed_client, monkeypatch):
    monkeypatch.setattr(workspaces_router, "delete_stroke", lambda _sid, _uid: True)
    response = authed_client.delete(f"/strokes/{SAMPLE_UUID}")
    assert response.status_code == 200
    assert response.json() == {"message": "Stroke deleted successfully."}


def test_ocr_rejects_unsupported_document_type(authed_client, monkeypatch):
    monkeypatch.setattr(
        media_router,
        "get_media",
        lambda _media_id: StoredMedia(
            filename="notes.txt",
            content_type="text/plain",
            file_data=b"hello",
        ),
    )
    response = authed_client.post(f"/media/{SAMPLE_UUID}/ocr")
    assert response.status_code == 415


@pytest.mark.parametrize(
    "exc_cls,expected_status",
    [
        (httpx.ReadTimeout, 504),
        (httpx.ConnectError, 502),
    ],
)
def test_ocr_handles_upstream_network_failures(
    authed_client, monkeypatch, exc_cls, expected_status
):
    monkeypatch.setenv("OCR_SPACE_API_KEY", "test-key")
    monkeypatch.setattr(
        media_router,
        "get_media",
        lambda _media_id: StoredMedia(
            filename="scan.png",
            content_type="image/png",
            file_data=b"fake-image",
        ),
    )

    class FailingAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, *args, **kwargs):
            raise exc_cls("upstream error")

    monkeypatch.setattr(httpx, "AsyncClient", FailingAsyncClient)
    response = authed_client.post(f"/media/{SAMPLE_UUID}/ocr")
    assert response.status_code == expected_status