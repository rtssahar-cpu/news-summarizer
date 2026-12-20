import logging
from datetime import date

from anthropic import (
    Anthropic,
    APIConnectionError,
    APIStatusError,
    InternalServerError,
    RateLimitError,
    transform_schema,
)
from anthropic.types import Message, OutputConfigParam

from app.entities.daily_overview import DailyOverview
from app.interface_adapters.gateways.daily_overview_output import DailyOverviewOutput
from app.interface_adapters.gateways.daily_overview_prompt import (
    build_overview_system_prompt,
    build_overview_user_message,
)
from app.use_cases.brief_chat_responder import DailyBrief
from app.use_cases.errors import DailyOverviewRequestError, DailyOverviewUnavailableError

logger = logging.getLogger(__name__)

MODEL = "claude-sonnet-5-5"
# 考える分のトークンも含む、1日分（全言語分）の上限
MAX_OUTPUT_TOKENS = 16_000
OUTPUT_CONFIG: OutputConfigParam = {
    "effort": "medium",
    "format": {"type": "json_schema", "schema": transform_schema(DailyOverviewOutput)},
}


class ClaudeDailyOverviewGenerator:
    """Claude APIで今日の要点を作る `DailyOverviewGenerator` の実装。"""

    def __init__(self, client: Anthropic) -> None:
        self._client = client

    def generate(self, brief: DailyBrief) -> DailyOverview:
        try:
            response = self._client.messages.create(
                model=MODEL,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=build_overview_system_prompt(),
                messages=[{"role": "user", "content": build_overview_user_message(brief)}],
                output_config=OUTPUT_CONFIG,
            )
        except (APIConnectionError, APIStatusError) as error:
            raise _to_overview_error(brief.day, error) from error
        logger.info(
            "今日の要点を作りました: %s（入力%dトークン、出力%dトークン）",
            brief.day.isoformat(),
            response.usage.input_tokens,
            response.usage.output_tokens,
        )
        return _to_overview(brief, response)


def _to_overview_error(
    day: date, error: APIConnectionError | APIStatusError
) -> DailyOverviewUnavailableError | DailyOverviewRequestError:
    """SDKの自動リトライ後もなお失敗した例外を、対応の仕方で分けて変換する。"""
    if isinstance(error, APIConnectionError):
        return DailyOverviewUnavailableError(day, f"通信エラー: {error}")
    # 529（OverloadedError）もInternalServerErrorのサブクラス
    if isinstance(error, RateLimitError | InternalServerError):
        return DailyOverviewUnavailableError(day, f"APIが一時的に利用できません: {error.message}")
    return DailyOverviewRequestError(error.message)


def _to_overview(brief: DailyBrief, response: Message) -> DailyOverview:
    """応答の停止理由を確認してから、テキストをスキーマで検証してエンティティに変換する。"""
    if response.stop_reason == "refusal":
        raise DailyOverviewUnavailableError(brief.day, "応答が拒否されました")
    if response.stop_reason == "max_tokens":
        raise DailyOverviewUnavailableError(brief.day, "応答が出力上限に達しました")
    text = "".join(block.text for block in response.content if block.type == "text")
    known_article_ids = frozenset(article.article_id for article in brief.articles)
    # pydanticのValidationErrorもValueErrorのサブクラスのため、まとめて捕捉する
    try:
        output = DailyOverviewOutput.model_validate_json(text)
        overview = output.to_entity(known_article_ids)
    except ValueError as error:
        raise DailyOverviewUnavailableError(brief.day, f"応答を解析できません: {error}") from error
    _warn_removed_parts(brief.day, output, overview, known_article_ids)
    return overview


def _warn_removed_parts(
    day: date,
    output: DailyOverviewOutput,
    overview: DailyOverview,
    known_article_ids: frozenset[int],
) -> None:
    unknown_article_ids = output.find_unknown_article_ids(known_article_ids)
    dropped_item_count = len(output.items) - len(overview.items)
    if unknown_article_ids or dropped_item_count:
        logger.warning(
            "要点から、渡した記事にないidを除きました: %s（id=%s、外した項目%d件）",
            day.isoformat(),
            list(unknown_article_ids),
            dropped_item_count,
        )
