from dataclasses import replace
from datetime import UTC, date, datetime

import pytest

from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.interface_adapters.gateways.brief_chat_prompt import (
    build_chat_messages,
    build_chat_system_prompt,
)
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.brief_chat_responder import ChatMessage, ChatRole, DailyBrief, UserLanguage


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
    prompt = build_chat_system_prompt(BRIEF, UserLanguage.JAPANESE)

    assert "2026-12-19のブリーフ" in prompt
    for article in BRIEF.articles:
        assert f"<title>{article.title}</title>" in prompt
        assert f"<url>{article.url}</url>" in prompt
        assert article.summary_text in prompt


def test_system_prompt_shows_published_date_in_jst() -> None:
    assert "<published_date>2026-12-18</published_date>" in build_chat_system_prompt(
        BRIEF, UserLanguage.JAPANESE
    )


def test_system_prompt_shows_label_for_each_answer_language() -> None:
    prompt = build_chat_system_prompt(BRIEF, UserLanguage.JAPANESE)

    assert "日本語なら「ブリーフにはない情報」" in prompt
    assert "英語なら「Not in the brief」" in prompt
    assert "ヘブライ語なら「מידע שאינו בתדריך」" in prompt


@pytest.mark.parametrize(
    ("language", "name", "title"),
    [
        (UserLanguage.JAPANESE, "日本語", "契約の締結"),
        (UserLanguage.ENGLISH, "英語", "Contract signed"),
        (UserLanguage.HEBREW, "ヘブライ語", "נחתם חוזה"),
    ],
)
def test_system_prompt_uses_title_in_user_language_with_japanese_summary(
    language: UserLanguage, name: str, title: str
) -> None:
    translated = replace(
        make_article(1, "契約の締結"),
        translations=(
            ArticleTranslation(TranslationLanguage.ENGLISH, "Contract signed", "Summary"),
            ArticleTranslation(TranslationLanguage.HEBREW, "נחתם חוזה", "תקציר"),
        ),
    )

    prompt = build_chat_system_prompt(DailyBrief(BRIEF.day, (translated,)), language)

    assert f"言語が分からない場合は、\n  {name}で答えて" in prompt
    assert f"<title>{title}</title>" in prompt
    assert translated.summary_text in prompt
    assert "Summary" not in prompt
    assert "תקציר" not in prompt


def test_system_prompt_uses_japanese_title_when_translation_is_missing() -> None:
    prompt = build_chat_system_prompt(BRIEF, UserLanguage.ENGLISH)

    assert "<title>契約の締結</title>" in prompt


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
