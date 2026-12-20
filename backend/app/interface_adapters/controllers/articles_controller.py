from collections.abc import Callable, Iterator
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.interface_adapters.controllers.article_schemas import SummarizedArticleListResponse
from app.use_cases.read_summarized_day import SummarizedDayReader

# リクエストごとにユースケースを渡す関数（FastAPIの依存関数）。
# yield の後でDBのSessionを閉じられるよう、ジェネレーターにしている
DayReaderProvider = Callable[[], Iterator[SummarizedDayReader]]


def build_articles_router(provide_day_reader: DayReaderProvider) -> APIRouter:
    router = APIRouter()

    @router.get("/articles", response_model=SummarizedArticleListResponse)
    def list_summarized_articles(
        day_reader: Annotated[SummarizedDayReader, Depends(provide_day_reader)],
        requested_day: Annotated[date | None, Query(alias="date")] = None,
    ) -> SummarizedArticleListResponse:
        """`date`（JST、YYYY-MM-DD）に要約した記事の一覧と要点を返す。省略時は今日（JST）。"""
        return SummarizedArticleListResponse.from_summarized_day(day_reader.read(requested_day))

    return router
