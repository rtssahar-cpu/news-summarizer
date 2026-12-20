from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.entities.article_translation import TranslationLanguage
from app.entities.category import Category
from app.use_cases.article_summary_reader import SummarizedArticle


class ArticleTranslationResponse(BaseModel):
    """記事のタイトルと要約を、1つの言語に訳したもの。"""

    model_config = ConfigDict(frozen=True)

    title: str
    summary_text: str


class SummarizedArticleResponse(BaseModel):
    """一覧APIで返す記事1件分のJSON。本文は返さない（全文は `url` の元記事で読む）。

    `title` と `summary_text` は常に原文の日本語。
    `translations` は言語コード（`en` / `he`）ごとの訳で、
    まだ訳がない記事は空（画面側は日本語で表示する）。
    """

    model_config = ConfigDict(frozen=True)

    article_id: int
    source: str
    url: str
    title: str
    published_at: datetime
    summary_text: str
    matched_categories: list[Category]
    mentions_price: bool
    mentions_israel: bool
    summarized_at: datetime
    translations: dict[TranslationLanguage, ArticleTranslationResponse]

    @classmethod
    def from_summarized_article(cls, article: SummarizedArticle) -> "SummarizedArticleResponse":
        return cls(
            article_id=article.article_id,
            source=article.source,
            url=article.url,
            title=article.title,
            published_at=article.published_at,
            summary_text=article.summary_text,
            matched_categories=list(article.matched_categories),
            mentions_price=article.mentions_price,
            mentions_israel=article.mentions_israel,
            summarized_at=article.summarized_at,
            translations={
                translation.language: ArticleTranslationResponse(
                    title=translation.title, summary_text=translation.summary_text
                )
                for translation in article.translations
            },
        )


class SummarizedArticleListResponse(BaseModel):
    """`GET /articles` の応答。どの日（JST）の一覧かを `date` で返す。"""

    model_config = ConfigDict(frozen=True)

    date: date
    articles: list[SummarizedArticleResponse]
