from collections.abc import Iterator
from datetime import UTC, date, datetime
from unittest.mock import MagicMock, create_autospec

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.entities.daily_overview import DailyOverview, LocalizedText
from app.interface_adapters.controllers.articles_controller import build_articles_router
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.list_summarized_articles import JST
from app.use_cases.read_summarized_day import SummarizedDay, SummarizedDayReader

SUMMARIZED_ARTICLE = SummarizedArticle(
    article_id=1,
    source="mod",
    url="https://www.mod.go.jp/j/press/news/2026/11/18a.html",
    title="お知らせ",
    published_at=datetime(2026, 11, 18, tzinfo=JST),
    summary_text="概要: お知らせ。",
    matched_categories=(),
    mentions_price=False,
    mentions_israel=False,
    summarized_at=datetime(2026, 11, 17, 21, tzinfo=UTC),
)
OVERVIEW = DailyOverview(LocalizedText("結論", "Conclusion", "מסקנה"), ())


def make_client(day_reader: MagicMock) -> TestClient:
    def provide_day_reader() -> Iterator[SummarizedDayReader]:
        yield day_reader

    app = FastAPI()
    app.include_router(build_articles_router(provide_day_reader))
    return TestClient(app)


def make_day_reader(content: SummarizedDay) -> MagicMock:
    day_reader: MagicMock = create_autospec(SummarizedDayReader, instance=True)
    day_reader.read.return_value = content
    return day_reader


def test_returns_articles_and_overview_for_requested_date() -> None:
    day = date(2026, 11, 18)
    day_reader = make_day_reader(SummarizedDay(day, (SUMMARIZED_ARTICLE,), OVERVIEW))

    response = make_client(day_reader).get("/articles", params={"date": "2026-11-18"})

    assert response.status_code == 200
    body = response.json()
    assert body["date"] == "2026-11-18"
    assert body["overview"]["conclusion"]["ja"] == "結論"
    assert [article["article_id"] for article in body["articles"]] == [1]
    day_reader.read.assert_called_once_with(day)


def test_leaves_day_to_use_case_when_date_is_omitted() -> None:
    day_reader = make_day_reader(SummarizedDay(date(2026, 11, 25), (), None))

    response = make_client(day_reader).get("/articles")

    assert response.status_code == 200
    assert response.json() == {"date": "2026-11-25", "overview": None, "articles": []}
    day_reader.read.assert_called_once_with(None)


def test_rejects_invalid_date_format_with_422() -> None:
    day_reader = make_day_reader(SummarizedDay(date(2026, 11, 18), (), None))

    response = make_client(day_reader).get("/articles", params={"date": "2026/11/18"})

    assert response.status_code == 422
    day_reader.read.assert_not_called()
