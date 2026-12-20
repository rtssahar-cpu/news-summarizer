import logging

from app.entities.daily_overview import DailyOverview
from app.use_cases.brief_chat_responder import DailyBrief
from app.use_cases.daily_overview_generator import DailyOverviewGenerator
from app.use_cases.daily_overview_repository import DailyOverviewRepository
from app.use_cases.errors import DailyOverviewUnavailableError
from app.use_cases.list_summarized_articles import SummarizedArticleLister

# 要点は当日分しか作らず、翌日に再挑戦できないため、失敗したら1回だけ作り直す
MAX_ATTEMPTS = 2

logger = logging.getLogger(__name__)


class TodayOverviewCreator:
    """今日（JST）要約した全記事から今日の要点を作り、DBに保存するユースケース。"""

    def __init__(
        self,
        lister: SummarizedArticleLister,
        generator: DailyOverviewGenerator,
        repository: DailyOverviewRepository,
    ) -> None:
        self._lister = lister
        self._generator = generator
        self._repository = repository

    def run(self) -> None:
        """今日の要点を作って保存する。同じ日の要点があれば置き換える。

        今日要約した記事がなければ、AIを呼ばずに終える。要点を作れなかった場合は警告を出して
        終え、保存済みの要点があれば変えない。

        Raises:
            DailyOverviewRequestError: AIのサービスがリクエスト自体を受け付けない場合。
            ArticleStorageError: 保存先の読み書きに失敗した場合。
        """
        day = self._lister.today()
        articles = self._lister.list_for(day)
        if not articles:
            logger.info("今日要約した記事がないため、要点を作りません: %s", day.isoformat())
            return

        overview = self._generate_with_retry(DailyBrief(day, articles))
        if overview is None:
            return
        self._repository.save(day, overview)
        logger.info(
            "今日の要点を保存しました: %s（記事%d件から%d項目）",
            day.isoformat(),
            len(articles),
            len(overview.items),
        )

    def _generate_with_retry(self, brief: DailyBrief) -> DailyOverview | None:
        """要点を作る。`MAX_ATTEMPTS` 回とも失敗したら `None` を返す。"""
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                return self._generator.generate(brief)
            except DailyOverviewUnavailableError as error:
                logger.warning("要点の作成に失敗（%d/%d回目）: %s", attempt, MAX_ATTEMPTS, error)
        return None
