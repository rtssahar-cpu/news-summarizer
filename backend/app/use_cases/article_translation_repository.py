from dataclasses import dataclass
from typing import Protocol

from app.entities.article_translation import ArticleTranslation


@dataclass(frozen=True)
class UntranslatedArticle:
    """まだ翻訳がない記事の、翻訳に必要な項目（日本語のタイトルと要約）。"""

    article_id: int
    title: str
    summary_text: str


class ArticleTranslationRepository(Protocol):
    """記事の翻訳を永続化するポート。

    実装はinterface_adapters層のgatewayが担い、ユースケースにはこのProtocolを通じて注入する。
    """

    def list_untranslated(self, limit: int) -> tuple[UntranslatedArticle, ...]:
        """要約済みで翻訳が1つもない記事を、要約した日時の新しい順に最大 `limit` 件返す。

        Raises:
            ArticleStorageError: 保存先にアクセスできない場合。
        """
        ...

    def save_translations(
        self, article_id: int, translations: tuple[ArticleTranslation, ...]
    ) -> None:
        """1記事の全言語の翻訳を1つのトランザクションで保存し、確定する。

        失敗した場合はどの言語も保存しない（一部の言語だけ翻訳がある記事を作らないため）。

        Raises:
            ArticleStorageError: 保存先にアクセスできない、または保存に失敗した場合。
        """
        ...
