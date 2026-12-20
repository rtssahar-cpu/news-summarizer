from datetime import UTC, date, datetime

from app.entities.article_analysis import ISRAEL_MENTION_CRITERION, PRICE_MENTION_CRITERION
from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.entities.category import CATEGORY_CRITERIA, Category
from app.interface_adapters.gateways.daily_overview_output import (
    DailyOverviewOutput,
    LocalizedTextOutput,
    OverviewItemOutput,
)
from app.interface_adapters.gateways.daily_overview_prompt import (
    build_overview_system_prompt,
    build_overview_user_message,
)
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.brief_chat_responder import DailyBrief


def make_article(article_id: int, categories: tuple[Category, ...]) -> SummarizedArticle:
    return SummarizedArticle(
        article_id=article_id,
        source="nec",
        url=f"https://example.com/news/{article_id}",
        title=f"記事{article_id}",
        published_at=datetime(2026, 12, 18, tzinfo=UTC),
        summary_text=f"概要: 記事{article_id}の要約",
        matched_categories=categories,
        mentions_price=False,
        mentions_israel=False,
        summarized_at=datetime(2026, 12, 18, 21, tzinfo=UTC),
        translations=(ArticleTranslation(TranslationLanguage.ENGLISH, "Title", "Overview"),),
    )


def test_system_prompt_contains_every_interest_criterion() -> None:
    prompt = build_overview_system_prompt()

    assert all(criterion in prompt for criterion in CATEGORY_CRITERIA.values())
    assert PRICE_MENTION_CRITERION in prompt
    assert ISRAEL_MENTION_CRITERION in prompt


def test_system_prompt_mentions_output_field_names() -> None:
    prompt = build_overview_system_prompt()
    field_names = {
        *DailyOverviewOutput.model_fields,
        *OverviewItemOutput.model_fields,
        *LocalizedTextOutput.model_fields,
    }

    assert all(field_name in prompt for field_name in field_names)


def test_user_message_contains_day_and_articles_with_and_without_categories() -> None:
    articles = (
        make_article(1, (Category.CONTRACTOR_NEC, Category.ELECTRONIC_WARFARE)),
        make_article(2, ()),
    )

    message = build_overview_user_message(DailyBrief(date(2026, 12, 19), articles))

    assert "2026-12-19の記事" in message
    assert '<article id="1" categories="contractor_nec,electronic_warfare">' in message
    assert '<article id="2" categories="">' in message
    for article in articles:
        assert f"<title>{article.title}</title>" in message
        assert f"<summary>\n{article.summary_text}\n</summary>" in message


def test_user_message_uses_japanese_original_instead_of_translations() -> None:
    message = build_overview_user_message(DailyBrief(date(2026, 12, 19), (make_article(1, ()),)))

    assert "Title" not in message
    assert "Overview" not in message
