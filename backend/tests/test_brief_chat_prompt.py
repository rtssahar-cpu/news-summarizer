from datetime import UTC, date, datetime

from app.interface_adapters.gateways.brief_chat_prompt import (
    OUTSIDE_BRIEF_LABEL,
    build_chat_messages,
    build_chat_system_prompt,
)
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.brief_chat_responder import ChatMessage, ChatRole, DailyBrief


def make_article(article_id: int, title: str) -> SummarizedArticle:
    return SummarizedArticle(
        article_id=article_id,
        source="mhi",
        url=f"https://example.com/news/{article_id}",
        title=title,
        # 日本時間では 2026-12-18 00:00
        published_at=datetime(2026, 12, 17, 15, tzinfo=UTC),
        summary_text=f"概要: {title}の要約",
        matched_categories=(),
        mentions_price=False,
        mentions_israel=False,
        summarized_at=datetime(2026, 12, 18, 21, tzinfo=UTC),
    )


BRIEF = DailyBrief(date(2026, 12, 19), (make_article(1, "契約の締結"), make_article(2, "試験")))


def test_system_prompt_contains_day_and_all_articles() -> None:
    prompt = build_chat_system_prompt(BRIEF)

    assert "2026-12-19のブリーフ" in prompt
    for article in BRIEF.articles:
        assert f"<title>{article.title}</title>" in prompt
        assert f"<url>{article.url}</url>" in prompt
        assert article.summary_text in prompt


def test_system_prompt_shows_published_date_in_jst() -> None:
    assert "<published_date>2026-12-18</published_date>" in build_chat_system_prompt(BRIEF)


def test_system_prompt_requires_label_for_information_outside_brief() -> None:
    assert f"必ず「{OUTSIDE_BRIEF_LABEL}」と明記" in build_chat_system_prompt(BRIEF)


def test_messages_keep_history_order_and_end_with_question() -> None:
    history = (
        ChatMessage(ChatRole.USER, "今日の要点は？"),
        ChatMessage(ChatRole.ASSISTANT, "契約が1件あります。"),
    )

    assert build_chat_messages(history, "金額は？") == [
        {"role": "user", "content": "今日の要点は？"},
        {"role": "assistant", "content": "契約が1件あります。"},
        {"role": "user", "content": "金額は？"},
    ]


def test_messages_contain_only_question_when_history_is_empty() -> None:
    assert build_chat_messages((), "金額は？") == [{"role": "user", "content": "金額は？"}]
