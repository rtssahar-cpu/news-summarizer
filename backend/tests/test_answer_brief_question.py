from datetime import UTC, date, datetime
from unittest.mock import create_autospec

import pytest

from app.use_cases.answer_brief_question import BriefQuestionAnswerer
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.brief_chat_responder import (
    AnswerSettings,
    BriefChatResponder,
    ChatMessage,
    ChatModel,
    ChatRole,
    DailyBrief,
    ThinkingEffort,
    UserLanguage,
)
from app.use_cases.errors import ArticleStorageError, BriefNotFoundError
from app.use_cases.list_summarized_articles import SummarizedArticleLister

DAY = date(2026, 12, 18)
HISTORY = (
    ChatMessage(ChatRole.USER, "今日の要点は？"),
    ChatMessage(ChatRole.ASSISTANT, "契約が1件あります。"),
)
QUESTION = "三菱重工の契約は？"
SETTINGS = AnswerSettings(ChatModel.OPUS, ThinkingEffort.HIGH, UserLanguage.JAPANESE)
ARTICLE = SummarizedArticle(
    article_id=1,
    source="mhi",
    url="https://www.mhi.com/jp/news/261218.html",
    title="防衛装備庁と契約を締結",
    published_at=datetime(2026, 12, 18, tzinfo=UTC),
    summary_text="概要: 防衛装備庁と契約を締結した。",
    matched_categories=(),
    mentions_price=False,
    mentions_israel=False,
    summarized_at=datetime(2026, 12, 17, 21, tzinfo=UTC),
)


def test_answer_streams_response_based_on_brief_of_the_day() -> None:
    lister = create_autospec(SummarizedArticleLister, instance=True)
    lister.list_for.return_value = (ARTICLE,)
    responder = create_autospec(BriefChatResponder, instance=True)
    responder.stream_answer.return_value = iter(["防衛装備庁と", "締結しました。"])

    pieces = BriefQuestionAnswerer(lister, responder).answer(DAY, HISTORY, QUESTION, SETTINGS)

    assert list(pieces) == ["防衛装備庁と", "締結しました。"]
    lister.list_for.assert_called_once_with(DAY)
    responder.stream_answer.assert_called_once_with(
        DailyBrief(DAY, (ARTICLE,)), HISTORY, QUESTION, SETTINGS
    )


def test_answer_raises_without_calling_ai_when_no_articles() -> None:
    lister = create_autospec(SummarizedArticleLister, instance=True)
    lister.list_for.return_value = ()
    responder = create_autospec(BriefChatResponder, instance=True)

    # 戻り値を読み進めなくても、呼び出した時点で送出されること
    with pytest.raises(BriefNotFoundError):
        BriefQuestionAnswerer(lister, responder).answer(DAY, HISTORY, QUESTION, SETTINGS)

    responder.stream_answer.assert_not_called()


def test_answer_propagates_storage_error_without_calling_ai() -> None:
    lister = create_autospec(SummarizedArticleLister, instance=True)
    lister.list_for.side_effect = ArticleStorageError("接続できない")
    responder = create_autospec(BriefChatResponder, instance=True)

    with pytest.raises(ArticleStorageError):
        BriefQuestionAnswerer(lister, responder).answer(DAY, HISTORY, QUESTION, SETTINGS)

    responder.stream_answer.assert_not_called()
