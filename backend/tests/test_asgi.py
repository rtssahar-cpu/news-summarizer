import logging
from collections.abc import Iterator
from datetime import date
from pathlib import Path
from unittest.mock import MagicMock, create_autospec, patch

import pytest
from fastapi.testclient import TestClient

from app.frameworks import asgi
from app.frameworks.asgi import (
    build_answerer_provider,
    create_app,
    resolve_frontend_directory,
)
from app.use_cases.access_policy import (
    AccessPolicy,
    AllowedEmailsPolicy,
    UnrestrictedAccessPolicy,
)
from app.use_cases.answer_brief_question import BriefQuestionAnswerer
from app.use_cases.errors import ArticleStorageError
from app.use_cases.read_summarized_day import SummarizedDay, SummarizedDayReader


def make_client(day_reader: MagicMock, access_policy: AccessPolicy | None = None) -> TestClient:
    def provide_day_reader() -> Iterator[SummarizedDayReader]:
        yield day_reader

    return TestClient(
        create_app(
            app_version="test-sha",
            access_policy=access_policy or UnrestrictedAccessPolicy(),
            provide_day_reader=provide_day_reader,
        )
    )


def test_articles_endpoint_uses_injected_day_reader() -> None:
    day_reader = create_autospec(SummarizedDayReader, instance=True)
    day_reader.read.return_value = SummarizedDay(date(2026, 11, 18), (), None)

    response = make_client(day_reader).get("/api/articles", params={"date": "2026-11-18"})

    assert response.status_code == 200
    assert response.json() == {"date": "2026-11-18", "overview": None, "articles": []}
    day_reader.read.assert_called_once_with(date(2026, 11, 18))


def test_request_not_permitted_by_policy_is_rejected() -> None:
    day_reader = create_autospec(SummarizedDayReader, instance=True)

    response = make_client(day_reader, AllowedEmailsPolicy([])).get("/api/articles")

    assert response.status_code == 403
    day_reader.read.assert_not_called()


def test_storage_error_is_converted_to_500_by_registered_handler() -> None:
    day_reader = create_autospec(SummarizedDayReader, instance=True)
    day_reader.read.side_effect = ArticleStorageError("DBに接続できません")

    response = make_client(day_reader).get("/api/articles", params={"date": "2026-11-18"})

    assert response.status_code == 500
    assert response.json() == {"detail": "サーバー内部でエラーが発生しました"}


def test_provider_closes_session_after_response() -> None:
    session = MagicMock()
    with patch.object(asgi, "SessionLocal", return_value=session):
        provider = asgi.provide_summarized_day_reader()
        day_reader = next(provider)
        session.__exit__.assert_not_called()
        provider.close()

    assert isinstance(day_reader, SummarizedDayReader)
    session.__exit__.assert_called_once()


def test_chat_endpoint_uses_injected_answerer() -> None:
    answerer = create_autospec(BriefQuestionAnswerer, instance=True)
    answerer.answer.return_value = iter(["契約です。"])

    def provide_answerer() -> Iterator[BriefQuestionAnswerer]:
        yield answerer

    app = create_app(
        "test-sha",
        UnrestrictedAccessPolicy(),
        asgi.provide_summarized_day_reader,
        provide_answerer,
    )
    response = TestClient(app).post("/api/briefs/2026-12-18/chat", json={"question": "要点は？"})

    assert response.status_code == 200
    assert "契約です。" in response.text


def test_chat_endpoint_does_not_exist_without_answerer() -> None:
    client = make_client(create_autospec(SummarizedDayReader, instance=True))

    response = client.post("/api/briefs/2026-12-18/chat", json={"question": "要点は？"})

    assert response.status_code == 404


@pytest.mark.parametrize("api_key", [None, ""])
def test_answerer_provider_is_not_built_without_api_key(api_key: str | None) -> None:
    assert build_answerer_provider(api_key) is None


def test_answerer_provider_closes_session_after_response() -> None:
    session = MagicMock()
    provide_answerer = build_answerer_provider("test-key")
    assert provide_answerer is not None
    with patch.object(asgi, "SessionLocal", return_value=session):
        provider = provide_answerer()
        answerer = next(provider)
        session.__exit__.assert_not_called()
        next(provider, None)

    assert isinstance(answerer, BriefQuestionAnswerer)
    session.__exit__.assert_called_once()


def test_app_info_logs_are_enabled_on_startup() -> None:
    app_logger = logging.getLogger("app")
    original_level = app_logger.level

    try:
        with make_client(create_autospec(SummarizedDayReader, instance=True)):
            assert app_logger.level == logging.INFO
    finally:
        # ほかのテストのログに影響させないため
        app_logger.setLevel(original_level)


@pytest.mark.parametrize(
    ("directory", "expected"), [(None, None), ("", None), ("/srv/frontend", Path("/srv/frontend"))]
)
def test_frontend_directory_is_resolved_from_environment(
    directory: str | None, expected: Path | None
) -> None:
    assert resolve_frontend_directory(directory) == expected
