import logging
from collections.abc import Iterator, Mapping
from types import MappingProxyType

from anthropic import (
    Anthropic,
    APIConnectionError,
    APIStatusError,
    InternalServerError,
    RateLimitError,
)
from anthropic.types import Message, OutputConfigParam

from app.interface_adapters.gateways.brief_chat_prompt import (
    build_chat_messages,
    build_chat_system_prompt,
)
from app.use_cases.brief_chat_responder import (
    AnswerSettings,
    ChatMessage,
    ChatModel,
    DailyBrief,
    ThinkingEffort,
)
from app.use_cases.errors import BriefChatRequestError, BriefChatUnavailableError

logger = logging.getLogger(__name__)

# 考える分のトークンも含む、1回の回答の上限
MAX_OUTPUT_TOKENS = 16_000
MODEL_IDS: Mapping[ChatModel, str] = MappingProxyType(
    {
        ChatModel.HAIKU: "claude-haiku-5-5",
        ChatModel.SONNET: "claude-sonnet-5-5",
        ChatModel.OPUS: "claude-opus-5-5",
    }
)
OUTPUT_CONFIGS: Mapping[ThinkingEffort, OutputConfigParam] = MappingProxyType(
    {
        ThinkingEffort.LOW: {"effort": "low"},
        ThinkingEffort.MEDIUM: {"effort": "medium"},
        ThinkingEffort.HIGH: {"effort": "high"},
    }
)


class ClaudeBriefChatResponder:
    """Claude APIで質問に答える `BriefChatResponder` の実装。"""

    def __init__(self, client: Anthropic) -> None:
        self._client = client

    def stream_answer(
        self,
        brief: DailyBrief,
        history: tuple[ChatMessage, ...],
        question: str,
        settings: AnswerSettings,
    ) -> Iterator[str]:
        try:
            with self._client.messages.stream(
                model=MODEL_IDS[settings.model],
                max_tokens=MAX_OUTPUT_TOKENS,
                # 続けて質問したときに要約一覧の分の料金を抑えるため、キャッシュさせる
                system=[
                    {
                        "type": "text",
                        "text": build_chat_system_prompt(brief, settings.language),
                        "cache_control": {"type": "ephemeral"},
                    }
                ],
                messages=build_chat_messages(history, question),
                output_config=OUTPUT_CONFIGS[settings.effort],
            ) as stream:
                yield from stream.text_stream
                response = stream.get_final_message()
        except (APIConnectionError, APIStatusError) as error:
            raise _to_chat_error(error) from error
        _log_usage(response, settings)
        _ensure_completed(response)


def _to_chat_error(
    error: APIConnectionError | APIStatusError,
) -> BriefChatUnavailableError | BriefChatRequestError:
    if isinstance(error, APIConnectionError):
        return BriefChatUnavailableError(f"通信エラー: {error}")
    # 回答の途中のエラーは、種類によらずステータス200のAPIStatusErrorになる。
    # リクエスト自体は受け付けられているため、一時的な障害として扱う
    is_mid_stream = error.response.is_success
    # 529（OverloadedError）もInternalServerErrorのサブクラス
    if is_mid_stream or isinstance(error, RateLimitError | InternalServerError):
        return BriefChatUnavailableError(f"APIが一時的に利用できません: {error.message}")
    return BriefChatRequestError(error.message)


def _log_usage(response: Message, settings: AnswerSettings) -> None:
    usage = response.usage
    logger.info(
        "質問に回答しました: %s・%s（入力%d、キャッシュ書き込み%d・読み出し%d、出力%dトークン）",
        settings.model,
        settings.effort,
        usage.input_tokens,
        usage.cache_creation_input_tokens or 0,
        usage.cache_read_input_tokens or 0,
        usage.output_tokens,
    )


def _ensure_completed(response: Message) -> None:
    """回答が最後まで生成されたことを確認する（途中で止まった回答を完成したものと誤解させないため）。"""
    if response.stop_reason == "refusal":
        raise BriefChatUnavailableError("応答が拒否されました")
    if response.stop_reason == "max_tokens":
        raise BriefChatUnavailableError("応答が出力上限に達しました")
