from datetime import UTC, date, datetime
from unittest.mock import MagicMock, call, create_autospec

import pytest

from app.entities.daily_overview import DailyOverview, LocalizedText
from app.use_cases.article_summary_reader import ArticleSummaryReader, SummarizedArticle
from app.use_cases.brief_chat_responder import DailyBrief
from app.use_cases.create_daily_overview import TodayOverviewCreator
from app.use_cases.daily_overview_generator import DailyOverviewGenerator
from app.use_cases.daily_overview_repository import DailyOverviewRepository
from app.use_cases.errors import (
    ArticleStorageError,
    DailyOverviewRequestError,
    DailyOverviewUnavailableError,
)
from app.use_cases.list_summarized_articles import SummarizedArticleLister

# 日次処理が動く6:00 JST。UTCではまだ前日
NOW = datetime(2026, 12, 19, 21, tzinfo=UTC)
TODAY = date(2026, 12, 20)
ARTICLE = SummarizedArticle(
    article_id=1,
    source="mhi",
    url="https://example.com/news/1",
    title="防衛装備庁と契約を締結",
    published_at=datetime(2026, 12, 18, tzinfo=UTC),
    summary_text="概要: 防衛装備庁と契約を締結した。",
    matched_categories=(),
    mentions_price=False,
    mentions_israel=False,
    summarized_at=NOW,
)
BRIEF = DailyBrief(TODAY, (ARTICLE,))
OVERVIEW = DailyOverview(
    conclusion=LocalizedText(japanese="結論", english="Conclusion", hebrew="מסקנה"), items=()
)
UNAVAILABLE = DailyOverviewUnavailableError(TODAY, "空の文")


def make_lister(articles: tuple[SummarizedArticle, ...] = (ARTICLE,)) -> SummarizedArticleLister:
    reader = create_autospec(ArticleSummaryReader, instance=True)
    reader.list_summarized_between.return_value = articles
    return SummarizedArticleLister(reader, clock=lambda: NOW)


def make_generator(*outcomes: DailyOverview | Exception) -> MagicMock:
    generator: MagicMock = create_autospec(DailyOverviewGenerator, instance=True)
    generator.generate.side_effect = outcomes
    return generator


def make_repository() -> MagicMock:
    repository: MagicMock = create_autospec(DailyOverviewRepository, instance=True)
    return repository


def test_run_creates_and_saves_overview_of_today_in_jst() -> None:
    generator, repository = make_generator(OVERVIEW), make_repository()

    TodayOverviewCreator(make_lister(), generator, repository).run()

    generator.generate.assert_called_once_with(BRIEF)
    repository.save.assert_called_once_with(TODAY, OVERVIEW)


def test_run_does_not_call_ai_when_no_article_was_summarized_today() -> None:
    generator, repository = make_generator(), make_repository()

    TodayOverviewCreator(make_lister(articles=()), generator, repository).run()

    generator.generate.assert_not_called()
    repository.save.assert_not_called()


def test_run_retries_once_when_overview_cannot_be_created(
    caplog: pytest.LogCaptureFixture,
) -> None:
    generator, repository = make_generator(UNAVAILABLE, OVERVIEW), make_repository()

    TodayOverviewCreator(make_lister(), generator, repository).run()

    assert generator.generate.call_args_list == [call(BRIEF), call(BRIEF)]
    repository.save.assert_called_once_with(TODAY, OVERVIEW)
    assert [record.levelname for record in caplog.records] == ["WARNING"]


def test_run_gives_up_without_saving_after_second_failure(
    caplog: pytest.LogCaptureFixture,
) -> None:
    generator, repository = make_generator(UNAVAILABLE, UNAVAILABLE), make_repository()

    TodayOverviewCreator(make_lister(), generator, repository).run()

    assert generator.generate.call_count == 2
    repository.save.assert_not_called()
    assert [record.levelname for record in caplog.records] == ["WARNING", "WARNING"]


def test_run_aborts_without_retry_when_request_is_rejected() -> None:
    generator, repository = (
        make_generator(DailyOverviewRequestError("認証エラー")),
        make_repository(),
    )

    with pytest.raises(DailyOverviewRequestError):
        TodayOverviewCreator(make_lister(), generator, repository).run()
    generator.generate.assert_called_once_with(BRIEF)
    repository.save.assert_not_called()


def test_run_aborts_when_overview_cannot_be_saved() -> None:
    generator, repository = make_generator(OVERVIEW), make_repository()
    repository.save.side_effect = ArticleStorageError("接続できません")

    with pytest.raises(ArticleStorageError):
        TodayOverviewCreator(make_lister(), generator, repository).run()
    generator.generate.assert_called_once_with(BRIEF)
