import logging

from anthropic import (
    Anthropic,
    APIConnectionError,
    APIStatusError,
    InternalServerError,
    RateLimitError,
    transform_schema,
)
from anthropic.types import Message, OutputConfigParam

from app.entities.article_translation import ArticleTranslation
from app.interface_adapters.gateways.article_translation_output import ArticleTranslationOutput
from app.interface_adapters.gateways.article_translation_prompt import (
    TRANSLATION_SYSTEM_PROMPT,
    build_translation_user_message,
)
from app.use_cases.article_translation_repository import UntranslatedArticle
from app.use_cases.errors import (
    ArticleTranslationRequestError,
    ArticleTranslationUnavailableError,
)

logger = logging.getLogger(__name__)

MODEL = "claude-sonnet-5-5"
# 考える分のトークンも含む、1記事（全言語分）の上限
MAX_OUTPUT_TOKENS = 16_000
OUTPUT_CONFIG: OutputConfigParam = {
    "effort": "medium",
    "format": {"type": "json_schema", "schema": transform_schema(ArticleTranslationOutput)},
}


class ClaudeArticleTranslator:
    """Claude APIで記事のタイトルと要約を訳す `ArticleTranslator` の実装。"""

    def __init__(self, client: Anthropic) -> None:
        self._client = client

    def translate(self, article: UntranslatedArticle) -> tuple[ArticleTranslation, ...]:
        try:
            response = self._client.messages.create(
                model=MODEL,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=TRANSLATION_SYSTEM_PROMPT,
                messages=[{"role": "user", "content": build_translation_user_message(article)}],
                output_config=OUTPUT_CONFIG,
            )
        except (APIConnectionError, APIStatusError) as error:
            raise _to_translation_error(article.article_id, error) from error
        logger.info(
            "記事を翻訳しました: id=%d（入力%dトークン、出力%dトークン）",
            article.article_id,
            response.usage.input_tokens,
            response.usage.output_tokens,
        )
        return _to_translations(article.article_id, response)


def _to_translation_error(
    article_id: int, error: APIConnectionError | APIStatusError
) -> ArticleTranslationUnavailableError | ArticleTranslationRequestError:
    """SDKの自動リトライ後もなお失敗した例外を、対応の仕方で分けて変換する。"""
    if isinstance(error, APIConnectionError):
        return ArticleTranslationUnavailableError(article_id, f"通信エラー: {error}")
    # 529（OverloadedError）もInternalServerErrorのサブクラス
    if isinstance(error, RateLimitError | InternalServerError):
        return ArticleTranslationUnavailableError(
            article_id, f"APIが一時的に利用できません: {error.message}"
        )
    return ArticleTranslationRequestError(error.message)


def _to_translations(article_id: int, response: Message) -> tuple[ArticleTranslation, ...]:
    """応答の停止理由を確認してから、テキストをスキーマで検証してエンティティに変換する。"""
    if response.stop_reason == "refusal":
        raise ArticleTranslationUnavailableError(article_id, "応答が拒否されました")
    if response.stop_reason == "max_tokens":
        raise ArticleTranslationUnavailableError(article_id, "応答が出力上限に達しました")
    text = "".join(block.text for block in response.content if block.type == "text")
    # pydanticのValidationErrorもValueErrorのサブクラスのため、まとめて捕捉する
    try:
        return ArticleTranslationOutput.model_validate_json(text).to_entities()
    except ValueError as error:
        raise ArticleTranslationUnavailableError(
            article_id, f"応答を解析できません: {error}"
        ) from error
