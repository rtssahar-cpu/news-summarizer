import dataclasses
from datetime import UTC, date, datetime

from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.entities.category import Category
from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem
from app.interface_adapters.controllers.article_schemas import (
    DailyOverviewResponse,
    SummarizedArticleListResponse,
    SummarizedArticleResponse,
)
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.list_summarized_articles import JST
from app.use_cases.read_summarized_day import SummarizedDay

DAY = date(2026, 11, 18)
SUMMARIZED_ARTICLE = SummarizedArticle(
    article_id=1,
    source="mod",
    url="https://www.mod.go.jp/j/press/news/2026/11/18a.html",
    title="お知らせ",
    published_at=datetime(2026, 11, 18, tzinfo=JST),
    summary_text="概要: お知らせ。",
    matched_categories=(Category.STANDOFF_MISSILE, Category.CONTRACTOR_MITSUBISHI_HEAVY),
    mentions_price=True,
    mentions_israel=False,
    summarized_at=datetime(2026, 11, 17, 21, tzinfo=UTC),
    translations=(
        ArticleTranslation(TranslationLanguage.ENGLISH, "Notice", "Overview: Notice."),
        ArticleTranslation(TranslationLanguage.HEBREW, "הודעה", "סקירה: הודעה."),
    ),
)

OVERVIEW = DailyOverview(
    conclusion=LocalizedText("結論。", "Conclusion.", "מסקנה."),
    items=(
        OverviewItem(
            article_ids=(1, 2),
            headline=LocalizedText("見出し", "Headline", "כותרת"),
            detail=LocalizedText("詳細。", "Detail.", "פירוט."),
        ),
    ),
)


def test_list_response_serializes_to_snake_case_json_with_date() -> None:
    response = SummarizedArticleListResponse.from_summarized_day(
        SummarizedDay(DAY, (SUMMARIZED_ARTICLE,), OVERVIEW)
    )

    assert response.model_dump(mode="json") == {
        "date": "2026-11-18",
        "overview": {
            "conclusion": {"ja": "結論。", "en": "Conclusion.", "he": "מסקנה."},
            "items": [
                {
                    "article_ids": [1, 2],
                    "headline": {"ja": "見出し", "en": "Headline", "he": "כותרת"},
                    "detail": {"ja": "詳細。", "en": "Detail.", "he": "פירוט."},
                }
            ],
        },
        "articles": [
            {
                "article_id": 1,
                "source": "mod",
                "url": "https://www.mod.go.jp/j/press/news/2026/11/18a.html",
                "title": "お知らせ",
                "published_at": "2026-11-18T00:00:00+09:00",
                "summary_text": "概要: お知らせ。",
                "matched_categories": ["standoff_missile", "contractor_mitsubishi_heavy"],
                "mentions_price": True,
                "mentions_israel": False,
                "summarized_at": "2026-11-17T21:00:00Z",
                "translations": {
                    "en": {"title": "Notice", "summary_text": "Overview: Notice."},
                    "he": {"title": "הודעה", "summary_text": "סקירה: הודעה."},
                },
            }
        ],
    }


def test_untranslated_article_is_serialized_with_empty_translations() -> None:
    untranslated = dataclasses.replace(SUMMARIZED_ARTICLE, translations=())

    response = SummarizedArticleResponse.from_summarized_article(untranslated)

    body = response.model_dump(mode="json")
    assert (body["title"], body["translations"]) == ("お知らせ", {})


def test_day_without_overview_is_serialized_with_null() -> None:
    response = SummarizedArticleListResponse.from_summarized_day(
        SummarizedDay(DAY, (SUMMARIZED_ARTICLE,), None)
    )

    body = response.model_dump(mode="json")
    assert body["overview"] is None
    assert len(body["articles"]) == 1


def test_overview_is_serialized_with_language_codes() -> None:
    assert DailyOverviewResponse.from_daily_overview(OVERVIEW).model_dump(mode="json") == {
        "conclusion": {"ja": "結論。", "en": "Conclusion.", "he": "מסקנה."},
        "items": [
            {
                "article_ids": [1, 2],
                "headline": {"ja": "見出し", "en": "Headline", "he": "כותרת"},
                "detail": {"ja": "詳細。", "en": "Detail.", "he": "פירוט."},
            }
        ],
    }


def test_overview_without_items_is_serialized_with_conclusion_only() -> None:
    overview = DailyOverview(OVERVIEW.conclusion, ())

    assert DailyOverviewResponse.from_daily_overview(overview).model_dump(mode="json") == {
        "conclusion": {"ja": "結論。", "en": "Conclusion.", "he": "מסקנה."},
        "items": [],
    }
