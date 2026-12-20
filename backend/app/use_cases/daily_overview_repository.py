from datetime import date
from typing import Protocol

from app.entities.daily_overview import DailyOverview


class DailyOverviewRepository(Protocol):
    """今日の要点を永続化するポート。

    実装はinterface_adapters層のgatewayが担い、ユースケースにはこのProtocolを通じて注入する。
    """

    def save(self, day: date, overview: DailyOverview) -> None:
        """`day`（JST）の要点を保存し、確定する。同じ日の要点があれば、新しい要点で置き換える。

        失敗した場合は、保存済みの要点を変えない。

        Raises:
            ArticleStorageError: 保存先にアクセスできない、または保存に失敗した場合。
        """
        ...

    def find_by_day(self, day: date) -> DailyOverview | None:
        """`day`（JST）の要点を返す。要点がない日は `None` を返す。

        Raises:
            ArticleStorageError: 保存先にアクセスできない場合。
        """
        ...
