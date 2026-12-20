from datetime import UTC, date, datetime
from unittest.mock import MagicMock, create_autospec

import pytest

from app.entities.daily_overview import DailyOverview, LocalizedText
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.daily_overview_repository import DailyOverviewRepository
from app.use_cases.errors import ArticleStorageError
from app.use_cases.list_summarized_articles import JST, SummarizedArticleLister
from app.use_cases.read_summarized_day import SummarizedDay, SummarizedDayReader

DAY = date(2026, 12, 20)
TODAY = date(2026, 12, 21)
OVERVIEW = DailyOverview(LocalizedText("結論", "Conclusion", "מסקנה"), ())
ARTICLE = SummarizedArticle(
    article_id=1,
    source="mod",
    url="https://www.mod.go.jp/j/press/news/2026/12/20a.html",
    title="お知らせ",
    published_at=datetime(2026, 12, 20, tzinfo=JST),
    summary_text="概要: お知らせ。",
    matched_categories=(),
    mentions_price=False,
    mentions_israel=False,
    summarized_at=datetime(2026, 12, 19, 21, tzinfo=UTC),
)


@pytest.fixture
def lister() -> MagicMock:
    mock: MagicMock = create_autospec(SummarizedArticleLister, instance=True)
    mock.list_for.return_value = (ARTICLE,)
    mock.today.return_value = TODAY
    return mock


@pytest.fixture
def repository() -> MagicMock:
    mock: MagicMock = create_autospec(DailyOverviewRepository, instance=True)
    mock.find_by_day.return_value = OVERVIEW
    return mock


def test_reads_articles_and_overview_of_the_day(lister: MagicMock, repository: MagicMock) -> None:
    result = SummarizedDayReader(lister, repository).read(DAY)

    assert result == SummarizedDay(DAY, (ARTICLE,), OVERVIEW)
    lister.list_for.assert_called_once_with(DAY)
    repository.find_by_day.assert_called_once_with(DAY)


def test_articles_are_returned_on_day_without_overview(
    lister: MagicMock, repository: MagicMock
) -> None:
    repository.find_by_day.return_value = None

    assert SummarizedDayReader(lister, repository).read(DAY) == SummarizedDay(DAY, (ARTICLE,), None)


def test_reads_today_when_day_is_omitted(lister: MagicMock, repository: MagicMock) -> None:
    assert SummarizedDayReader(lister, repository).read().day == TODAY

    # 読み出しの途中で日付が変わっても、一覧と要点が別の日にならないよう、同じ日を使う
    lister.today.assert_called_once_with()
    lister.list_for.assert_called_once_with(TODAY)
    repository.find_by_day.assert_called_once_with(TODAY)


def test_storage_error_is_propagated(lister: MagicMock, repository: MagicMock) -> None:
    repository.find_by_day.side_effect = ArticleStorageError("DBに接続できません")

    with pytest.raises(ArticleStorageError):
        SummarizedDayReader(lister, repository).read(DAY)
