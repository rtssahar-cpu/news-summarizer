from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.orm import Session

from app.entities.category import Category
from app.interface_adapters.gateways.models import ArticleModel, SummaryModel
from app.interface_adapters.gateways.sqlalchemy_article_summary_reader import (
    SqlAlchemyArticleSummaryReader,
)

pytestmark = pytest.mark.integration

RANGE_START = datetime(2026, 10, 27, 15, 0, tzinfo=UTC)
RANGE_END = RANGE_START + timedelta(days=1)


def store_summarized_article(
    session: Session, url: str, published_at: datetime, summarized_at: datetime
) -> None:
    """要約した時刻を固定するため、リポジトリを通さずORMモデルで直接保存する。"""
    article = ArticleModel(
        source="mod", url=url, title=f"記事 {url}", body="本文", published_at=published_at
    )
    article.summary = SummaryModel(
        summary_text=f"要約 {url}",
        matched_categories=["standoff_missile"],
        mentions_price=False,
        mentions_israel=True,
        created_at=summarized_at,
    )
    session.add(article)
    session.commit()


def test_returns_only_articles_summarized_within_range(db_session: Session) -> None:
    published_at = datetime(2026, 10, 20, tzinfo=UTC)
    one_second = timedelta(seconds=1)
    store_summarized_article(db_session, "before", published_at, RANGE_START - one_second)
    store_summarized_article(db_session, "at-start", published_at, RANGE_START)
    store_summarized_article(db_session, "before-end", published_at, RANGE_END - one_second)
    store_summarized_article(db_session, "at-end", published_at, RANGE_END)

    articles = SqlAlchemyArticleSummaryReader(db_session).list_summarized_between(
        RANGE_START, RANGE_END
    )

    # 開始は含み、終了は含まない
    assert {article.url for article in articles} == {"at-start", "before-end"}


def test_orders_by_published_at_desc_then_id_desc(db_session: Session) -> None:
    older = datetime(2026, 10, 20, tzinfo=UTC)
    newer = datetime(2026, 10, 21, tzinfo=UTC)
    store_summarized_article(db_session, "older", older, RANGE_START)
    store_summarized_article(db_session, "newer-first-id", newer, RANGE_START)
    store_summarized_article(db_session, "newer-second-id", newer, RANGE_START)

    articles = SqlAlchemyArticleSummaryReader(db_session).list_summarized_between(
        RANGE_START, RANGE_END
    )

    assert [article.url for article in articles] == ["newer-second-id", "newer-first-id", "older"]
    first = articles[0]
    assert first.matched_categories == (Category.STANDOFF_MISSILE,)
    assert (first.summary_text, first.mentions_price, first.mentions_israel) == (
        "要約 newer-second-id",
        False,
        True,
    )
    assert (first.published_at, first.summarized_at) == (newer, RANGE_START)


def test_returns_empty_tuple_when_no_article_in_range(db_session: Session) -> None:
    store_summarized_article(
        db_session, "outside", datetime(2026, 10, 20, tzinfo=UTC), RANGE_END + timedelta(days=1)
    )

    articles = SqlAlchemyArticleSummaryReader(db_session).list_summarized_between(
        RANGE_START, RANGE_END
    )

    assert articles == ()
