from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.entities.article_translation import TranslationLanguage
from app.entities.category import Category
from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.read_summarized_day import SummarizedDay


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


class LocalizedTextResponse(BaseModel):
    """同じ内容を3つの言語で書いた文。キーは言語コードで、3言語とも必ずある。"""

    model_config = ConfigDict(frozen=True)

    ja: str
    en: str
    he: str

    @classmethod
    def from_localized_text(cls, text: LocalizedText) -> "LocalizedTextResponse":
        return cls(ja=text.japanese, en=text.english, he=text.hebrew)


class OverviewItemResponse(BaseModel):
    """今日の要点の1項目。`article_ids` は元にした記事の `article_id`。"""

    model_config = ConfigDict(frozen=True)

    article_ids: list[int]
    headline: LocalizedTextResponse
    detail: LocalizedTextResponse

    @classmethod
    def from_overview_item(cls, item: OverviewItem) -> "OverviewItemResponse":
        return cls(
            article_ids=list(item.article_ids),
            headline=LocalizedTextResponse.from_localized_text(item.headline),
            detail=LocalizedTextResponse.from_localized_text(item.detail),
        )


class DailyOverviewResponse(BaseModel):
    """今日の要点。知っておく必要のある記事がない日は、`items` が空で `conclusion` だけになる。"""

    model_config = ConfigDict(frozen=True)

    conclusion: LocalizedTextResponse
    items: list[OverviewItemResponse]

    @classmethod
    def from_daily_overview(cls, overview: DailyOverview) -> "DailyOverviewResponse":
        return cls(
            conclusion=LocalizedTextResponse.from_localized_text(overview.conclusion),
            items=[OverviewItemResponse.from_overview_item(item) for item in overview.items],
        )


class SummarizedArticleListResponse(BaseModel):
    """`GET /api/articles` の応答。どの日（JST）の一覧かを `date` で返す。

    要点がない日（導入前の日付・作れなかった日）は `overview` が `null` になる。
    """

    model_config = ConfigDict(frozen=True)

    date: date
    overview: DailyOverviewResponse | None
    articles: list[SummarizedArticleResponse]

    @classmethod
    def from_summarized_day(cls, content: SummarizedDay) -> "SummarizedArticleListResponse":
        overview = content.overview
        return cls(
            date=content.day,
            overview=None
            if overview is None
            else DailyOverviewResponse.from_daily_overview(overview),
            articles=[
                SummarizedArticleResponse.from_summarized_article(article)
                for article in content.articles
            ],
        )
