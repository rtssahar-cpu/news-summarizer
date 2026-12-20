import json
from collections.abc import Iterator
from datetime import date
from typing import Any
from unittest.mock import MagicMock, create_autospec

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.interface_adapters.controllers.brief_chat_controller import build_brief_chat_router
from app.interface_adapters.controllers.error_handlers import (
    BRIEF_NOT_FOUND_DETAIL,
    EXTERNAL_SERVICE_ERROR_DETAIL,
    INTERNAL_ERROR_DETAIL,
    register_error_handlers,
)
from app.use_cases.answer_brief_question import BriefQuestionAnswerer
from app.use_cases.brief_chat_responder import (
    AnswerSettings,
    ChatMessage,
    ChatModel,
    ChatRole,
    ThinkingEffort,
    UserLanguage,
)
from app.use_cases.errors import (
    ApplicationError,
    BriefChatRequestError,
    BriefChatUnavailableError,
    BriefNotFoundError,
)

URL = "/briefs/2026-12-18/chat"
DAY = date(2026, 12, 18)
PAIR = [{"role": "user", "text": "要点は？"}, {"role": "assistant", "text": "契約です。"}]


@pytest.fixture
def answerer() -> MagicMock:
    mock: MagicMock = create_autospec(BriefQuestionAnswerer, instance=True)
    mock.answer.side_effect = lambda *_: iter(["契約を\n", "締結しました。"])
    return mock


@pytest.fixture
def client(answerer: MagicMock) -> TestClient:
    def provide_answerer() -> Iterator[BriefQuestionAnswerer]:
        yield answerer

    app = FastAPI()
    register_error_handlers(app)
    app.include_router(build_brief_chat_router(provide_answerer))
    return TestClient(app)


def parse_events(body: str) -> list[tuple[str, dict[str, Any]]]:
    blocks = [block.split("\n") for block in body.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


def fail_after(pieces: list[str], error: ApplicationError) -> Iterator[str]:
    yield from pieces
    raise error


def test_answer_is_streamed_as_sse_with_default_settings(
    client: TestClient, answerer: MagicMock
) -> None:
    response = client.post(URL, json={"question": " 契約は？ "})

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert parse_events(response.text) == [
        ("delta", {"text": "契約を\n"}),
        ("delta", {"text": "締結しました。"}),
        ("done", {}),
    ]
    answerer.answer.assert_called_once_with(
        DAY,
        (),
        "契約は？",
        AnswerSettings(ChatModel.SONNET, ThinkingEffort.LOW, UserLanguage.JAPANESE),
    )


def test_history_and_selected_settings_are_passed(client: TestClient, answerer: MagicMock) -> None:
    body = {
        "question": "金額は？",
        "history": PAIR,
        "model": "opus",
        "effort": "high",
        "language": "he",
    }

    assert client.post(URL, json=body).status_code == 200
    answerer.answer.assert_called_once_with(
        DAY,
        (ChatMessage(ChatRole.USER, "要点は？"), ChatMessage(ChatRole.ASSISTANT, "契約です。")),
        "金額は？",
        AnswerSettings(ChatModel.OPUS, ThinkingEffort.HIGH, UserLanguage.HEBREW),
    )


def test_input_at_the_limits_is_accepted(client: TestClient) -> None:
    longest_pair = [{"role": role, "text": "あ" * 10_000} for role in ("user", "assistant")]

    response = client.post(URL, json={"question": "あ" * 1_000, "history": longest_pair * 10})

    assert response.status_code == 200


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"question": "  "},
        {"question": "あ" * 1_001},
        {"question": "質問", "history": PAIR * 11},
        {"question": "質問", "history": [PAIR[0], {"role": "assistant", "text": "あ" * 10_001}]},
        {"question": "質問", "history": PAIR[:1]},
        {"question": "質問", "history": PAIR[::-1]},
        {"question": "質問", "model": "unknown"},
        {"question": "質問", "effort": "max"},
        {"question": "質問", "language": "fr"},
    ],
)
def test_invalid_request_is_rejected_without_calling_ai(
    client: TestClient, answerer: MagicMock, body: dict[str, Any]
) -> None:
    assert client.post(URL, json=body).status_code == 422
    answerer.answer.assert_not_called()


def test_invalid_date_is_rejected(client: TestClient) -> None:
    assert client.post("/briefs/2026-1218/chat", json={"question": "質問"}).status_code == 422


def test_missing_brief_is_not_found(client: TestClient, answerer: MagicMock) -> None:
    answerer.answer.side_effect = BriefNotFoundError(DAY)

    response = client.post(URL, json={"question": "質問"})

    assert response.status_code == 404
    assert response.json() == {"detail": BRIEF_NOT_FOUND_DETAIL}


@pytest.mark.parametrize(
    ("error", "status_code", "detail"),
    [
        (BriefChatUnavailableError("混雑"), 503, EXTERNAL_SERVICE_ERROR_DETAIL),
        (BriefChatRequestError("認証エラー"), 500, INTERNAL_ERROR_DETAIL),
    ],
)
def test_error_before_first_piece_is_returned_as_http_error(
    client: TestClient,
    answerer: MagicMock,
    error: ApplicationError,
    status_code: int,
    detail: str,
) -> None:
    answerer.answer.side_effect = lambda *_: fail_after([], error)

    response = client.post(URL, json={"question": "質問"})

    assert response.status_code == status_code
    assert response.json() == {"detail": detail}


def test_error_in_the_middle_is_sent_as_error_event_without_done(
    client: TestClient, answerer: MagicMock
) -> None:
    answerer.answer.side_effect = lambda *_: fail_after(
        ["契約を"], BriefChatUnavailableError("混雑")
    )

    response = client.post(URL, json={"question": "質問"})

    assert response.status_code == 200
    assert parse_events(response.text) == [
        ("delta", {"text": "契約を"}),
        ("error", {"detail": EXTERNAL_SERVICE_ERROR_DETAIL}),
    ]
