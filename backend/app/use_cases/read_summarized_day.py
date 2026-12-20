from dataclasses import dataclass
from datetime import date

from app.entities.daily_overview import DailyOverview
from app.use_cases.article_summary_reader import SummarizedArticle
from app.use_cases.daily_overview_repository import DailyOverviewRepository
from app.use_cases.list_summarized_articles import SummarizedArticleLister


@dataclass(frozen=True)
class SummarizedDay:
    """ある日（JST）に要約した記事の一覧と、その日の要点。要点がない日は `overview` が `None`。"""

    day: date
    articles: tuple[SummarizedArticle, ...]
    overview: DailyOverview | None


class SummarizedDayReader:
    """一覧の画面に表示する1日分の内容（記事の一覧と今日の要点）を読み出すユースケース。"""

    def __init__(
        self, lister: SummarizedArticleLister, overview_repository: DailyOverviewRepository
    ) -> None:
        self._lister = lister
        self._overview_repository = overview_repository

    def read(self, day: date | None = None) -> SummarizedDay:
        """`day`（JST）の記事の一覧と要点を返す。`day` を省略した場合は今日（JST）とする。

        Raises:
            ArticleStorageError: 保存先にアクセスできない場合（捕捉せずに呼び出し元へ伝える）。
        """
        target_day = day if day is not None else self._lister.today()
        return SummarizedDay(
            day=target_day,
            articles=self._lister.list_for(target_day),
            overview=self._overview_repository.find_by_day(target_day),
        )
