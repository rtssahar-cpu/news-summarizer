import json
import logging
from datetime import UTC, date, datetime
from typing import Any
from unittest.mock import MagicMock

import httpx2
import pytest
from anthropic import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AuthenticationError,
    BadRequestError,
    InternalServerError,
    NotFoundError,
    OverloadedError,
    PermissionDeniedError,
    RateLimitError,
)
from anthropic.types import Message

from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem
from app.interface_adapters.gateways.claude_daily_overview_generator import (
    MODEL,
    ClaudeDailyOverviewGenerator,
)
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.brief_chat_responder import DailyBrief
from app.use_cases.daily_overview_generator import DailyOverviewGenerator
from app.use_cases.errors import DailyOverviewRequestError, DailyOverviewUnavailableError

DAY = date(2026, 12, 19)
TEXT = {"japanese": "契約", "english": "Contract", "hebrew": "חוזה"}
TEXT_ENTITY = LocalizedText(japanese="契約", english="Contract", hebrew="חוזה")
API_REQUEST = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")


def make_article(article_id: int) -> SummarizedArticle:
    return SummarizedArticle(
        article_id=article_id,
        source="nec",
        url=f"https://example.com/news/{article_id}",
        title=f"記事{article_id}",
        published_at=datetime(2026, 12, 18, tzinfo=UTC),
        summary_text="概要: 契約を締結した。",
        matched_categories=(),
        mentions_price=False,
        mentions_israel=False,
        summarized_at=datetime(2026, 12, 19, tzinfo=UTC),
    )


BRIEF = DailyBrief(DAY, (make_article(1), make_article(2)))


def make_output_text(*article_ids_of_items: list[int]) -> str:
    items = [
        {"article_ids": article_ids, "headline": TEXT, "detail": TEXT}
        for article_ids in article_ids_of_items
    ]
    return json.dumps({"items": items, "conclusion": TEXT})


def make_response(text: str, stop_reason: str = "end_turn") -> Message:
    return Message.model_validate(
        {
            "id": "msg_test",
            "type": "message",
            "role": "assistant",
            "model": MODEL,
            "content": [
                {"type": "thinking", "thinking": "", "signature": "sig"},
                {"type": "text", "text": text},
            ],
            "stop_reason": stop_reason,
            "stop_sequence": None,
            "usage": {"input_tokens": 18000, "output_tokens": 3100},
        }
    )


def make_status_error(error_class: type[APIStatusError], status_code: int) -> APIStatusError:
    """SDKがステータスコードに応じて送出する例外クラスで、エラー応答を作る。"""
    response = httpx2.Response(status_code, request=API_REQUEST)
    return error_class(f"Error code: {status_code}", response=response, body=None)


def make_generator(response: Message) -> tuple[DailyOverviewGenerator, MagicMock]:
    client = MagicMock()
    client.messages.create.return_value = response
    return ClaudeDailyOverviewGenerator(client), client


def make_failing_generator(error: Exception) -> DailyOverviewGenerator:
    client = MagicMock()
    client.messages.create.side_effect = error
    return ClaudeDailyOverviewGenerator(client)


def test_generate_returns_overview_from_one_api_call(caplog: pytest.LogCaptureFixture) -> None:
    generator, client = make_generator(make_response(make_output_text([2, 1])))

    overview = generator.generate(BRIEF)

    assert overview == DailyOverview(
        conclusion=TEXT_ENTITY, items=(OverviewItem((2, 1), TEXT_ENTITY, TEXT_ENTITY),)
    )
    client.messages.create.assert_called_once()
    request: dict[str, Any] = client.messages.create.call_args.kwargs
    assert request["model"] == "claude-sonnet-5-5"
    assert request["max_tokens"] == 16_000
    assert request["output_config"]["effort"] == "medium"
    assert request["output_config"]["format"]["type"] == "json_schema"
    assert '<article id="2"' in request["messages"][0]["content"]
    assert not [record for record in caplog.records if record.levelno >= logging.WARNING]


def test_generate_drops_item_without_given_article_and_warns(
    caplog: pytest.LogCaptureFixture,
) -> None:
    generator, _ = make_generator(make_response(make_output_text([1, 50], [999])))

    overview = generator.generate(BRIEF)

    assert [item.article_ids for item in overview.items] == [(1,)]
    assert "id=[50, 999]、外した項目1件" in caplog.text


@pytest.mark.parametrize(
    ("stop_reason", "message"),
    [("refusal", "拒否されました"), ("max_tokens", "出力上限に達しました")],
)
def test_generate_fails_when_response_stops_abnormally(stop_reason: str, message: str) -> None:
    generator, _ = make_generator(make_response('{"items": [{"article', stop_reason))

    with pytest.raises(DailyOverviewUnavailableError, match=message):
        generator.generate(BRIEF)


@pytest.mark.parametrize(
    "text",
    [
        "応答がJSONではない",
        json.dumps({"items": []}),
        json.dumps({"items": [], "conclusion": {**TEXT, "hebrew": " "}}),
    ],
)
def test_generate_fails_when_output_cannot_be_converted(text: str) -> None:
    generator, _ = make_generator(make_response(text))

    with pytest.raises(DailyOverviewUnavailableError, match="応答を解析できません"):
        generator.generate(BRIEF)


@pytest.mark.parametrize(
    "error",
    [
        make_status_error(RateLimitError, 429),
        make_status_error(InternalServerError, 500),
        make_status_error(OverloadedError, 529),
        APIConnectionError(request=API_REQUEST),
        APITimeoutError(request=API_REQUEST),
    ],
)
def test_generate_raises_unavailable_error_on_temporary_api_failure(error: Exception) -> None:
    generator = make_failing_generator(error)

    with pytest.raises(DailyOverviewUnavailableError) as raised:
        generator.generate(BRIEF)
    assert raised.value.day == DAY
    assert raised.value.__cause__ is error


@pytest.mark.parametrize(
    ("error_class", "status_code"),
    [
        (BadRequestError, 400),
        (AuthenticationError, 401),
        (PermissionDeniedError, 403),
        (NotFoundError, 404),
    ],
)
def test_generate_raises_request_error_when_api_rejects_request(
    error_class: type[APIStatusError], status_code: int
) -> None:
    error = make_status_error(error_class, status_code)
    generator = make_failing_generator(error)

    with pytest.raises(DailyOverviewRequestError, match=str(status_code)) as raised:
        generator.generate(BRIEF)
    assert raised.value.__cause__ is error
