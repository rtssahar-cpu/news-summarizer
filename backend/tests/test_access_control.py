import logging

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.interface_adapters.controllers.access_control import (
    SIGNED_IN_USER_HEADER,
    AccessControlMiddleware,
)
from app.interface_adapters.controllers.health_controller import build_health_router
from app.use_cases.access_policy import AllowedEmailsPolicy


@pytest.fixture
def client() -> TestClient:
    app = FastAPI()
    app.include_router(build_health_router("test-sha"))

    @app.get("/secret")
    def get_secret() -> str:
        return "secret"

    app.add_middleware(
        AccessControlMiddleware, access_policy=AllowedEmailsPolicy(["family@example.com"])
    )
    return TestClient(app)


def test_permitted_user_reaches_the_app(client: TestClient) -> None:
    response = client.get("/secret", headers={SIGNED_IN_USER_HEADER: "family@example.com"})

    assert response.status_code == 200
    assert response.json() == "secret"


@pytest.mark.parametrize("path", ["/secret", "/docs", "/openapi.json", "/unknown", "/health/x"])
@pytest.mark.parametrize("headers", [{}, {SIGNED_IN_USER_HEADER: "stranger@example.com"}])
def test_other_requests_are_rejected_on_every_path(
    client: TestClient, path: str, headers: dict[str, str]
) -> None:
    response = client.get(path, headers=headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "このアプリを使う権限がありません"}


def test_health_is_available_without_sign_in(client: TestClient) -> None:
    assert client.get("/health").status_code == 200


def test_rejection_is_logged_without_the_email(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.INFO, logger="app"):
        client.get("/secret")
        client.get("/secret", headers={SIGNED_IN_USER_HEADER: "stranger@example.com"})

    assert "ログインの情報がない" in caplog.text
    assert "許可の一覧にない" in caplog.text
    assert "stranger@example.com" not in caplog.text
