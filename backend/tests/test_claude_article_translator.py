import json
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

from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.interface_adapters.gateways.claude_article_translator import (
    MODEL,
    ClaudeArticleTranslator,
)
from app.use_cases.article_translation_repository import UntranslatedArticle
from app.use_cases.article_translator import ArticleTranslator
from app.use_cases.errors import (
    ArticleTranslationRequestError,
    ArticleTranslationUnavailableError,
)

ARTICLE = UntranslatedArticle(
    article_id=7, title="契約を締結", summary_text="概要: 契約を締結した。"
)
VALID_OUTPUT = {
    "english": {"title": "Contract signed", "summary_text": "Overview: A contract was signed."},
    "hebrew": {"title": "נחתם חוזה", "summary_text": "סקירה: נחתם חוזה."},
}
API_REQUEST = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")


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
            "usage": {"input_tokens": 900, "output_tokens": 1400},
        }
    )


def make_status_error(error_class: type[APIStatusError], status_code: int) -> APIStatusError:
    """SDKがステータスコードに応じて送出する例外クラスで、エラー応答を作る。"""
    response = httpx2.Response(status_code, request=API_REQUEST)
    return error_class(f"Error code: {status_code}", response=response, body=None)


def make_translator(response: Message) -> tuple[ArticleTranslator, MagicMock]:
    client = MagicMock()
    client.messages.create.return_value = response
    return ClaudeArticleTranslator(client), client


def make_failing_translator(error: Exception) -> ArticleTranslator:
    client = MagicMock()
    client.messages.create.side_effect = error
    return ClaudeArticleTranslator(client)


def test_translate_returns_all_languages_from_one_api_call() -> None:
    translator, client = make_translator(make_response(json.dumps(VALID_OUTPUT)))

    translations = translator.translate(ARTICLE)

    assert translations == (
        ArticleTranslation(
            TranslationLanguage.ENGLISH, "Contract signed", "Overview: A contract was signed."
        ),
        ArticleTranslation(TranslationLanguage.HEBREW, "נחתם חוזה", "סקירה: נחתם חוזה."),
    )
    client.messages.create.assert_called_once()
    request: dict[str, Any] = client.messages.create.call_args.kwargs
    assert request["model"] == MODEL
    assert request["output_config"]["effort"] == "medium"
    assert request["output_config"]["format"]["type"] == "json_schema"
    assert "<title>契約を締結</title>" in request["messages"][0]["content"]


@pytest.mark.parametrize(
    ("stop_reason", "message"),
    [("refusal", "拒否されました"), ("max_tokens", "出力上限に達しました")],
)
def test_translate_skips_article_when_response_stops_abnormally(
    stop_reason: str, message: str
) -> None:
    translator, _ = make_translator(make_response('{"english": {"title": "Con', stop_reason))

    with pytest.raises(ArticleTranslationUnavailableError, match=message):
        translator.translate(ARTICLE)


@pytest.mark.parametrize(
    "text",
    [
        "応答がJSONではない",
        json.dumps({"english": VALID_OUTPUT["english"]}),
        json.dumps({**VALID_OUTPUT, "hebrew": {"title": " ", "summary_text": "סקירה"}}),
    ],
)
def test_translate_skips_article_when_output_cannot_be_converted(text: str) -> None:
    translator, _ = make_translator(make_response(text))

    with pytest.raises(ArticleTranslationUnavailableError, match="応答を解析できません"):
        translator.translate(ARTICLE)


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
def test_translate_skips_article_on_temporary_api_failure(error: Exception) -> None:
    translator = make_failing_translator(error)

    with pytest.raises(ArticleTranslationUnavailableError) as raised:
        translator.translate(ARTICLE)
    assert raised.value.article_id == ARTICLE.article_id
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
def test_translate_raises_request_error_when_api_rejects_request(
    error_class: type[APIStatusError], status_code: int
) -> None:
    error = make_status_error(error_class, status_code)
    translator = make_failing_translator(error)

    with pytest.raises(ArticleTranslationRequestError, match=str(status_code)) as raised:
        translator.translate(ARTICLE)
    assert raised.value.__cause__ is error
