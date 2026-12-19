import logging
from dataclasses import dataclass

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from app.use_cases.errors import ApplicationError, BriefNotFoundError, ExternalServiceError

logger = logging.getLogger(__name__)

# 応答の本文は固定の文言にする（DBのエラー内容などの内部情報を外に出さない。詳細はログで見る）
EXTERNAL_SERVICE_ERROR_DETAIL = "一時的に処理できません。時間をおいて再度お試しください"
BRIEF_NOT_FOUND_DETAIL = "指定された日のブリーフはありません"
INTERNAL_ERROR_DETAIL = "サーバー内部でエラーが発生しました"


@dataclass(frozen=True)
class ErrorReport:
    """エラーについて、外に返してよい内容。"""

    status_code: int
    detail: str


def report_application_error(error: ApplicationError) -> ErrorReport:
    """`ApplicationError` のログを出し、外に返すステータスコードと文言を決める。

    ブリーフがない場合は404、外部起因（`ExternalServiceError`）は503・WARN、
    それ以外（自分起因）は500・ERRORとする。
    """
    if isinstance(error, BriefNotFoundError):
        return ErrorReport(status.HTTP_404_NOT_FOUND, BRIEF_NOT_FOUND_DETAIL)
    if isinstance(error, ExternalServiceError):
        logger.warning("外部サービスの障害でリクエストを処理できません: %s", error)
        return ErrorReport(status.HTTP_503_SERVICE_UNAVAILABLE, EXTERNAL_SERVICE_ERROR_DETAIL)
    logger.error("リクエストの処理中にエラーが発生しました: %s", error, exc_info=error)
    return ErrorReport(status.HTTP_500_INTERNAL_SERVER_ERROR, INTERNAL_ERROR_DETAIL)


def application_error_to_response(error: ApplicationError) -> JSONResponse:
    """`ApplicationError` をHTTPレスポンスに変換し、ログを出す。"""
    report = report_application_error(error)
    return JSONResponse(status_code=report.status_code, content={"detail": report.detail})


def register_error_handlers(app: FastAPI) -> None:
    """`ApplicationError`（とそのサブクラス）を捕捉する例外ハンドラーをアプリに登録する。"""

    @app.exception_handler(ApplicationError)
    async def handle_application_error(_request: Request, error: ApplicationError) -> JSONResponse:
        return application_error_to_response(error)

    # 想定外の例外（TypeError等）も、本文の形を {"detail": ...} にそろえる。
    # ログはここで出さない（Starletteが応答の後に例外を投げ直し、
    # uvicornがトレースバックをERRORで出すため）
    @app.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, _error: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": INTERNAL_ERROR_DETAIL},
        )
