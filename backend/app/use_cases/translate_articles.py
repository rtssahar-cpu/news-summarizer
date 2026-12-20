import logging
from dataclasses import dataclass

from app.use_cases.article_translation_repository import (
    ArticleTranslationRepository,
    UntranslatedArticle,
)
from app.use_cases.article_translator import ArticleTranslator
from app.use_cases.errors import ArticleTranslationUnavailableError

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class TranslationResult:
    """まだ訳がない記事をまとめて訳した結果の件数。"""

    translated_count: int
    failed_count: int


class UntranslatedArticlesTranslator:
    """まだ訳がない記事を、要約した日時の新しい順に1件ずつ訳してDBに保存する。"""

    def __init__(
        self,
        translator: ArticleTranslator,
        repository: ArticleTranslationRepository,
        max_articles: int = 100,
    ) -> None:
        self._translator = translator
        self._repository = repository
        self._max_articles = max_articles

    def run(self) -> TranslationResult:
        """最大 `max_articles` 件を訳し、件数を返す。

        記事ごとに保存を確定するため、途中で中断しても訳し終えた記事は残る。
        訳せなかった記事は保存せず、翌日に再挑戦させる。

        Raises:
            ArticleTranslationRequestError: 翻訳サービスがリクエスト自体を受け付けない場合。
            ArticleStorageError: 保存先の読み書きに失敗した場合。
        """
        articles = self._repository.list_untranslated(self._max_articles)
        successes = [self._translate_and_save(article) for article in articles]
        result = TranslationResult(
            translated_count=successes.count(True), failed_count=successes.count(False)
        )
        logger.info(
            "翻訳の処理結果: translated=%d, translation_failed=%d",
            result.translated_count,
            result.failed_count,
        )
        return result

    def _translate_and_save(self, article: UntranslatedArticle) -> bool:
        """記事を訳して保存できたかを返す。"""
        try:
            translations = self._translator.translate(article)
        except ArticleTranslationUnavailableError as error:
            logger.warning("記事を翻訳できないためスキップ: %s", error)
            return False

        self._repository.save_translations(article.article_id, translations)
        return True
