from datetime import date, timedelta

import pytest
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem
from app.interface_adapters.gateways.sqlalchemy_daily_overview_repository import (
    SqlAlchemyDailyOverviewRepository,
)
from app.use_cases.errors import ArticleStorageError

pytestmark = pytest.mark.integration

DAY = date(2026, 12, 20)


def make_text(label: str) -> LocalizedText:
    return LocalizedText(f"日本語 {label}", f"English {label}", f"עברית {label}")


def make_overview(label: str, *article_ids_per_item: tuple[int, ...]) -> DailyOverview:
    items = tuple(
        OverviewItem(article_ids, make_text(f"{label} headline"), make_text(f"{label} detail"))
        for article_ids in article_ids_per_item
    )
    return DailyOverview(make_text(f"{label} conclusion"), items)


def find_in_new_session(engine: Engine, day: date) -> DailyOverview | None:
    """保存に使ったSessionのキャッシュではなく、DBの値を読むため別のSessionで読み出す。"""
    with Session(engine) as session:
        return SqlAlchemyDailyOverviewRepository(session).find_by_day(day)


def test_saved_overview_is_found_only_on_its_day(
    db_session: Session, integration_engine: Engine
) -> None:
    overview = make_overview("first", (7, 3), (5,))

    SqlAlchemyDailyOverviewRepository(db_session).save(DAY, overview)

    assert find_in_new_session(integration_engine, DAY) == overview
    assert find_in_new_session(integration_engine, DAY - timedelta(days=1)) is None


def test_overview_without_items_is_stored(db_session: Session, integration_engine: Engine) -> None:
    overview = make_overview("quiet day")

    SqlAlchemyDailyOverviewRepository(db_session).save(DAY, overview)

    assert find_in_new_session(integration_engine, DAY) == overview


def test_saving_again_replaces_only_the_same_day(
    db_session: Session, integration_engine: Engine
) -> None:
    previous_day = DAY - timedelta(days=1)
    previous = make_overview("previous", (1,))
    rerun = make_overview("rerun", (7,), (8, 9))
    SqlAlchemyDailyOverviewRepository(db_session).save(previous_day, previous)
    SqlAlchemyDailyOverviewRepository(db_session).save(DAY, make_overview("first", (7,)))

    # 再実行は別のプロセス（別のSession）で行われる
    with Session(integration_engine) as rerun_session:
        SqlAlchemyDailyOverviewRepository(rerun_session).save(DAY, rerun)

    assert find_in_new_session(integration_engine, DAY) == rerun
    assert find_in_new_session(integration_engine, previous_day) == previous


def test_failed_save_keeps_stored_overview_and_session_remains_usable(
    db_session: Session, integration_engine: Engine
) -> None:
    repository = SqlAlchemyDailyOverviewRepository(db_session)
    stored = make_overview("stored", (7,))
    repository.save(DAY, stored)

    # PostgresのJSONBはNUL文字を保存できないため、保存の途中で失敗する
    with pytest.raises(ArticleStorageError):
        repository.save(DAY, make_overview("broken\x00", (8,)))
    assert find_in_new_session(integration_engine, DAY) == stored

    replacement = make_overview("replacement", (9,))
    repository.save(DAY, replacement)
    assert find_in_new_session(integration_engine, DAY) == replacement
