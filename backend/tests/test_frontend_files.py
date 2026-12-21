from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.frameworks.asgi import create_app
from app.interface_adapters.controllers.access_control import SIGNED_IN_USER_HEADER
from app.use_cases.access_policy import AllowedEmailsPolicy
from app.use_cases.read_summarized_day import SummarizedDayReader

PERMITTED = {SIGNED_IN_USER_HEADER: "family@example.com"}


def unused_day_reader_provider() -> Iterator[SummarizedDayReader]:
    raise AssertionError("画面のファイルの配信はユースケースを使わない")
    yield  # ジェネレーター関数にするための到達しない yield


def make_client(frontend_directory: Path | None) -> TestClient:
    return TestClient(
        create_app(
            app_version="test-sha",
            access_policy=AllowedEmailsPolicy(["family@example.com"]),
            provide_day_reader=unused_day_reader_provider,
            frontend_directory=frontend_directory,
        )
    )


@pytest.fixture
def client(tmp_path: Path) -> TestClient:
    (tmp_path / "index.html").write_text("<title>ブリーフ</title>", encoding="utf-8")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "index-abc.js").write_text("run()", encoding="utf-8")
    return make_client(tmp_path)


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/", "<title>ブリーフ</title>"),
        ("/?date=2026-12-18", "<title>ブリーフ</title>"),
        ("/assets/index-abc.js", "run()"),
    ],
)
def test_permitted_user_gets_frontend_files(client: TestClient, path: str, body: str) -> None:
    response = client.get(path, headers=PERMITTED)

    assert response.status_code == 200
    assert response.text == body
    assert response.headers["Cache-Control"] == "no-cache"


def test_unchanged_file_is_not_sent_again(client: TestClient) -> None:
    etag = client.get("/", headers=PERMITTED).headers["ETag"]

    response = client.get("/", headers={**PERMITTED, "If-None-Match": etag})

    assert response.status_code == 304
    assert response.headers["Cache-Control"] == "no-cache"


@pytest.mark.parametrize("path", ["/", "/assets/index-abc.js"])
def test_frontend_files_are_rejected_without_permission(client: TestClient, path: str) -> None:
    assert client.get(path).status_code == 403


def test_health_is_not_hidden_by_frontend_files(client: TestClient) -> None:
    assert client.get("/health").json() == {"status": "ok", "version": "test-sha"}


def test_unknown_api_path_returns_json_404(client: TestClient) -> None:
    response = client.get("/api/unknown", headers=PERMITTED)

    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}


def test_frontend_is_not_served_without_directory() -> None:
    assert make_client(None).get("/", headers=PERMITTED).status_code == 404


def test_missing_directory_fails_on_startup(tmp_path: Path) -> None:
    with pytest.raises(RuntimeError, match="does not exist"):
        make_client(tmp_path / "missing")
