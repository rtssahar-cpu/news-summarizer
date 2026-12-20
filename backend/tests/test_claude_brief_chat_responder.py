"""SDKの実際の例外の出方も含めて確認するため、SDKは本物を使い、HTTP通信だけを差し替える。"""

import json
import logging
from collections.abc import Callable, Iterator
from datetime import date
from typing import Any

import httpx2
import pytest
from anthropic import Anthropic

from app.interface_adapters.gateways.claude_brief_chat_responder import ClaudeBriefChatResponder
from app.use_cases.brief_chat_responder import (
    AnswerSettings,
    ChatMessage,
    ChatModel,
    ChatRole,
    DailyBrief,
    ThinkingEffort,
    UserLanguage,
)
from app.use_cases.errors import BriefChatRequestError, BriefChatUnavailableError

SETTINGS = AnswerSettings(ChatModel.SONNET, ThinkingEffort.LOW, UserLanguage.JAPANESE)
USAGE = {
    "input_tokens": 70,
    "cache_creation_input_tokens": 0,
    "cache_read_input_tokens": 5000,
    "output_tokens": 1,
}


def to_sse(*events: dict[str, Any]) -> bytes:
    return "".join(f"event: {e['type']}\ndata: {json.dumps(e)}\n\n" for e in events).encode()


MESSAGE_START = {
    "type": "message_start",
    "message": {
        "id": "msg_test",
        "type": "message",
        "role": "assistant",
        "model": "claude-sonnet-5-5",
        "content": [],
        "stop_reason": None,
        "stop_sequence": None,
        "usage": USAGE,
    },
}
TEXT_START = {
    "type": "content_block_start",
    "index": 0,
    "content_block": {"type": "text", "text": ""},
}


def text_delta(text: str) -> dict[str, Any]:
    return {
        "type": "content_block_delta",
        "index": 0,
        "delta": {"type": "text_delta", "text": text},
    }


def answer_body(stop_reason: str) -> bytes:
    return to_sse(
        MESSAGE_START,
        TEXT_START,
        text_delta("契約を"),
        text_delta("締結しました。"),
        {"type": "content_block_stop", "index": 0},
        {
            "type": "message_delta",
            "delta": {"stop_reason": stop_reason, "stop_sequence": None},
            "usage": {"output_tokens": 300},
        },
        {"type": "message_stop"},
    )


def stream_answer(
    handler: Callable[[httpx2.Request], httpx2.Response],
    settings: AnswerSettings = SETTINGS,
    history: tuple[ChatMessage, ...] = (),
) -> Iterator[str]:
    client = Anthropic(
        api_key="test",
        max_retries=0,
        http_client=httpx2.Client(transport=httpx2.MockTransport(handler)),
    )
    brief = DailyBrief(date(2026, 12, 18), ())
    return ClaudeBriefChatResponder(client).stream_answer(brief, history, "契約は？", settings)


def sse_response(content: bytes) -> httpx2.Response:
    return httpx2.Response(200, headers={"content-type": "text/event-stream"}, content=content)


@pytest.mark.parametrize(
    ("settings", "model_id", "effort"),
    [
        (
            AnswerSettings(ChatModel.HAIKU, ThinkingEffort.LOW, UserLanguage.JAPANESE),
            "claude-haiku-5-5",
            "low",
        ),
        (
            AnswerSettings(ChatModel.SONNET, ThinkingEffort.MEDIUM, UserLanguage.JAPANESE),
            "claude-sonnet-5-5",
            "medium",
        ),
        (
            AnswerSettings(ChatModel.OPUS, ThinkingEffort.HIGH, UserLanguage.JAPANESE),
            "claude-opus-5-5",
            "high",
        ),
    ],
)
def test_stream_answer_yields_text_using_selected_settings(
    settings: AnswerSettings, model_id: str, effort: str
) -> None:
    requests: list[dict[str, Any]] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        requests.append(json.loads(request.content))
        return sse_response(answer_body("end_turn"))

    history = (
        ChatMessage(ChatRole.USER, "今日の要点は？"),
        ChatMessage(ChatRole.ASSISTANT, "契約が1件あります。"),
    )

    assert list(stream_answer(handle, settings, history)) == ["契約を", "締結しました。"]
    (request,) = requests
    assert request["model"] == model_id
    assert request["output_config"] == {"effort": effort}
    assert "2026-12-18のブリーフ" in request["system"][0]["text"]
    assert request["system"][0]["cache_control"] == {"type": "ephemeral"}
    assert [m["content"] for m in request["messages"]] == [
        "今日の要点は？",
        "契約が1件あります。",
        "契約は？",
    ]


def test_stream_answer_tells_user_language_to_ai() -> None:
    system_prompts: list[str] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        system_prompts.append(json.loads(request.content)["system"][0]["text"])
        return sse_response(answer_body("end_turn"))

    settings = AnswerSettings(ChatModel.SONNET, ThinkingEffort.LOW, UserLanguage.HEBREW)

    assert list(stream_answer(handle, settings)) == ["契約を", "締結しました。"]
    (prompt,) = system_prompts
    assert "言語が分からない場合は、\n  ヘブライ語で答えて" in prompt


def test_stream_answer_logs_token_usage(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO):
        list(stream_answer(lambda _: sse_response(answer_body("end_turn"))))

    assert (
        "sonnet・low（入力70、キャッシュ書き込み0・読み出し5000、出力300トークン）" in caplog.text
    )


@pytest.mark.parametrize(
    ("stop_reason", "reason"),
    [("refusal", "応答が拒否されました"), ("max_tokens", "応答が出力上限に達しました")],
)
def test_incomplete_answer_raises_after_yielding_text(stop_reason: str, reason: str) -> None:
    pieces = stream_answer(lambda _: sse_response(answer_body(stop_reason)))

    assert [next(pieces), next(pieces)] == ["契約を", "締結しました。"]
    with pytest.raises(BriefChatUnavailableError, match=reason):
        next(pieces)


@pytest.mark.parametrize("status_code", [429, 500, 503, 529])
def test_temporary_api_failure_is_unavailable(status_code: int) -> None:
    with pytest.raises(BriefChatUnavailableError):
        list(stream_answer(lambda _: httpx2.Response(status_code)))


@pytest.mark.parametrize("status_code", [400, 401, 403, 404])
def test_rejected_request_is_request_error(status_code: int) -> None:
    with pytest.raises(BriefChatRequestError):
        list(stream_answer(lambda _: httpx2.Response(status_code)))


@pytest.mark.parametrize("error_type", ["overloaded_error", "api_error"])
def test_error_in_the_middle_of_answer_is_unavailable(error_type: str) -> None:
    error = {"type": "error", "error": {"type": error_type, "message": "failed"}}
    body = to_sse(MESSAGE_START, TEXT_START, text_delta("契約を"), error)
    pieces = stream_answer(lambda _: sse_response(body))

    assert next(pieces) == "契約を"
    with pytest.raises(BriefChatUnavailableError):
        next(pieces)


def test_connection_failure_is_unavailable() -> None:
    def fail(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused", request=request)

    with pytest.raises(BriefChatUnavailableError, match="通信エラー"):
        list(stream_answer(fail))
