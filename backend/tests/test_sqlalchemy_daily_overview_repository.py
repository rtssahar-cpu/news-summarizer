from datetime import date
from unittest.mock import MagicMock, create_autospec

import pytest
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem
from app.interface_adapters.gateways.models import DailyOverviewModel
from app.interface_adapters.gateways.sqlalchemy_daily_overview_repository import (
    SqlAlchemyDailyOverviewRepository,
)
from app.use_cases.daily_overview_repository import DailyOverviewRepository
from app.use_cases.errors import ArticleStorageError

DAY = date(2026, 12, 20)
CONCLUSION = LocalizedText("結論", "Conclusion", "מסקנה")
HEADLINE = LocalizedText("見出し", "Headline", "כותרת")
DETAIL = LocalizedText("詳細", "Detail", "פירוט")
OVERVIEW = DailyOverview(CONCLUSION, (OverviewItem((7, 3), HEADLINE, DETAIL),))
STORED_CONCLUSION = {"japanese": "結論", "english": "Conclusion", "hebrew": "מסקנה"}


def make_session() -> MagicMock:
    session: MagicMock = create_autospec(Session, instance=True)
    return session


def test_repository_satisfies_port() -> None:
    # 実装がポートの形に合うことを、代入の型チェック（mypy）で確認する
    repository: DailyOverviewRepository = SqlAlchemyDailyOverviewRepository(make_session())

    assert repository is not None


def test_save_merges_row_of_the_day_and_commits() -> None:
    session = make_session()

    SqlAlchemyDailyOverviewRepository(session).save(DAY, OVERVIEW)

    saved = session.merge.call_args.args[0]
    assert saved.day == DAY
    assert saved.conclusion == STORED_CONCLUSION
    assert [item["headline"]["english"] for item in saved.items] == ["Headline"]
    session.commit.assert_called_once_with()
    session.rollback.assert_not_called()


@pytest.mark.parametrize("failing_method", ["merge", "commit"])
def test_save_rolls_back_and_converts_database_error(failing_method: str) -> None:
    session = make_session()
    error = OperationalError("INSERT", {}, Exception("connection refused"))
    getattr(session, failing_method).side_effect = error

    with pytest.raises(ArticleStorageError, match="2026-12-20") as exc_info:
        SqlAlchemyDailyOverviewRepository(session).save(DAY, OVERVIEW)

    assert exc_info.value.__cause__ is error
    session.rollback.assert_called_once_with()


def test_find_by_day_converts_row_to_overview() -> None:
    session = make_session()
    text = {"japanese": "文", "english": "Text", "hebrew": "טקסט"}
    session.get.return_value = DailyOverviewModel(
        day=DAY,
        conclusion=STORED_CONCLUSION,
        items=[{"article_ids": [7, 3], "headline": text, "detail": text}],
    )

    overview = SqlAlchemyDailyOverviewRepository(session).find_by_day(DAY)

    expected_text = LocalizedText("文", "Text", "טקסט")
    assert overview == DailyOverview(
        CONCLUSION, (OverviewItem((7, 3), expected_text, expected_text),)
    )


def test_find_by_day_returns_none_when_day_has_no_overview() -> None:
    session = make_session()
    session.get.return_value = None

    assert SqlAlchemyDailyOverviewRepository(session).find_by_day(DAY) is None


def test_find_by_day_converts_database_error_to_storage_error() -> None:
    session = make_session()
    error = OperationalError("SELECT", {}, Exception("connection refused"))
    session.get.side_effect = error

    with pytest.raises(ArticleStorageError, match="2026-12-20") as exc_info:
        SqlAlchemyDailyOverviewRepository(session).find_by_day(DAY)

    assert exc_info.value.__cause__ is error
