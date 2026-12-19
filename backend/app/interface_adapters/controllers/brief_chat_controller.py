import json
from collections.abc import Callable, Iterator
from datetime import date
from itertools import chain
from typing import Annotated

from fastapi import APIRouter, Depends, Path
from fastapi.responses import StreamingResponse

from app.interface_adapters.controllers.brief_chat_schemas import BriefChatRequest
from app.interface_adapters.controllers.error_handlers import report_application_error
from app.use_cases.answer_brief_question import BriefQuestionAnswerer
from app.use_cases.errors import ApplicationError

# リクエストごとにユースケースを渡す関数（FastAPIの依存関数）
AnswererProvider = Callable[[], Iterator[BriefQuestionAnswerer]]


def build_brief_chat_router(provide_answerer: AnswererProvider) -> APIRouter:
    router = APIRouter()

    @router.post("/briefs/{date}/chat", response_class=StreamingResponse)
    def answer_brief_question(
        brief_day: Annotated[date, Path(alias="date")],
        request: BriefChatRequest,
        answerer: Annotated[BriefQuestionAnswerer, Depends(provide_answerer)],
    ) -> StreamingResponse:
        """`date`（JST、YYYY-MM-DD）のブリーフについての質問に、SSEで少しずつ答える。"""
        pieces = answerer.answer(
            brief_day, request.to_history(), request.question, request.to_settings()
        )
        # 応答を返し始めるとステータスコードを変えられないため、最初の1つを先に受け取り、
        # それまでに起きたエラーは通常のエラー応答（404・500・503）にする
        first_piece = next(pieces, "")
        return StreamingResponse(
            _to_sse_events(chain([first_piece], pieces)), media_type="text/event-stream"
        )

    return router


def _to_sse_events(pieces: Iterator[str]) -> Iterator[str]:
    """回答を `delta`、最後まで返せたことを `done`、途中のエラーを `error` のイベントにする。"""
    try:
        for piece in pieces:
            yield _format_sse_event("delta", {"text": piece})
    except ApplicationError as error:
        yield _format_sse_event("error", {"detail": report_application_error(error).detail})
        return
    yield _format_sse_event("done", {})


def _format_sse_event(event: str, data: dict[str, str]) -> str:
    # 改行はSSEの区切りになるため、JSONにして（\n に置き換えて）1行で送る
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
