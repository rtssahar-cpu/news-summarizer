from dataclasses import asdict
from datetime import date
from typing import Any

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem
from app.interface_adapters.gateways.models import DailyOverviewModel
from app.use_cases.errors import ArticleStorageError


class SqlAlchemyDailyOverviewRepository:
    """SQLAlchemyのSessionを使って今日の要点をDBに保存する `DailyOverviewRepository` の実装。

    Sessionの生成・破棄は呼び出し元（frameworks層）が担い、このクラスには注入する。
    """

    def __init__(self, session: Session) -> None:
        self._session = session

    def save(self, day: date, overview: DailyOverview) -> None:
        model = DailyOverviewModel(
            day=day,
            conclusion=asdict(overview.conclusion),
            items=[asdict(item) for item in overview.items],
        )
        try:
            # 同じ日の行があれば更新、なければ追加になる
            self._session.merge(model)
            self._session.commit()
        except SQLAlchemyError as error:
            self._session.rollback()
            raise ArticleStorageError(f"今日の要点を保存できません: {day.isoformat()}") from error

    def find_by_day(self, day: date) -> DailyOverview | None:
        try:
            model = self._session.get(DailyOverviewModel, day)
        except SQLAlchemyError as error:
            raise ArticleStorageError(f"今日の要点を読み出せません: {day.isoformat()}") from error
        return None if model is None else to_daily_overview(model)


def to_daily_overview(model: DailyOverviewModel) -> DailyOverview:
    return DailyOverview(
        conclusion=LocalizedText(**model.conclusion),
        items=tuple(to_overview_item(item) for item in model.items),
    )


def to_overview_item(item: dict[str, Any]) -> OverviewItem:
    return OverviewItem(
        article_ids=tuple(item["article_ids"]),
        headline=LocalizedText(**item["headline"]),
        detail=LocalizedText(**item["detail"]),
    )
