import logging
import os
from collections.abc import AsyncGenerator, Generator
from contextlib import asynccontextmanager
from pathlib import Path

from anthropic import Anthropic
from fastapi import FastAPI

from app.frameworks.access_settings import build_access_policy
from app.frameworks.database import SessionLocal
from app.frameworks.logging_config import LOG_FORMAT
from app.interface_adapters.controllers.access_control import AccessControlMiddleware
from app.interface_adapters.controllers.articles_controller import (
    DayReaderProvider,
    build_articles_router,
)
from app.interface_adapters.controllers.brief_chat_controller import (
    AnswererProvider,
    build_brief_chat_router,
)
from app.interface_adapters.controllers.error_handlers import register_error_handlers
from app.interface_adapters.controllers.frontend_files import FrontendFiles
from app.interface_adapters.controllers.health_controller import build_health_router
from app.interface_adapters.gateways.claude_brief_chat_responder import ClaudeBriefChatResponder
from app.interface_adapters.gateways.sqlalchemy_article_summary_reader import (
    SqlAlchemyArticleSummaryReader,
)
from app.interface_adapters.gateways.sqlalchemy_daily_overview_repository import (
    SqlAlchemyDailyOverviewRepository,
)
from app.use_cases.access_policy import AccessPolicy
from app.use_cases.answer_brief_question import BriefQuestionAnswerer
from app.use_cases.list_summarized_articles import SummarizedArticleLister
from app.use_cases.read_summarized_day import SummarizedDayReader

# 画面（/）と同じURLから配信するため、APIはこの下に置く。/health はデプロイ後の確認で使うため対象外
API_PREFIX = "/api"


@asynccontextmanager
async def configure_logging_on_startup(_app: FastAPI) -> AsyncGenerator[None, None]:
    """サーバーの起動時に、自分のアプリのログだけINFOから出す（ライブラリはWARNING以上のまま）。"""
    logging.basicConfig(format=LOG_FORMAT)
    logging.getLogger("app").setLevel(logging.INFO)
    yield


def provide_summarized_day_reader() -> Generator[SummarizedDayReader, None, None]:
    """リクエストごとにSessionを開いてユースケースを組み立て、応答の後にSessionを閉じる。"""
    with SessionLocal() as session:
        lister = SummarizedArticleLister(SqlAlchemyArticleSummaryReader(session))
        yield SummarizedDayReader(lister, SqlAlchemyDailyOverviewRepository(session))


def build_answerer_provider(anthropic_api_key: str | None) -> AnswererProvider | None:
    """対話のユースケースを渡す依存関数を作る。APIキーがなければ `None` を返す。"""
    if not anthropic_api_key:
        return None
    # 接続を使い回すため、クライアントはリクエストごとに作らずアプリ全体で共有する
    responder = ClaudeBriefChatResponder(Anthropic(api_key=anthropic_api_key))

    def provide_brief_question_answerer() -> Generator[BriefQuestionAnswerer, None, None]:
        with SessionLocal() as session:
            lister = SummarizedArticleLister(SqlAlchemyArticleSummaryReader(session))
            yield BriefQuestionAnswerer(lister, responder)

    return provide_brief_question_answerer


def resolve_frontend_directory(directory: str | None) -> Path | None:
    """環境変数 `FRONTEND_DIRECTORY` から、画面のファイルの置き場所を決める。未設定なら `None`。"""
    return Path(directory) if directory else None


def create_app(
    app_version: str,
    access_policy: AccessPolicy,
    provide_day_reader: DayReaderProvider,
    provide_answerer: AnswererProvider | None = None,
    frontend_directory: Path | None = None,
) -> FastAPI:
    """アプリを組み立てる。DBやAIに依存する部分（`provide_*`）はテストで差し替えられるよう注入する。

    対話のAPIは料金がかかるため、`provide_answerer` を渡した場合だけ登録する。
    画面は、`frontend_directory` を渡した場合だけ配信する（ローカルではViteが配信する）。
    """
    app = FastAPI(lifespan=configure_logging_on_startup)
    app.add_middleware(AccessControlMiddleware, access_policy=access_policy)
    register_error_handlers(app)
    app.include_router(build_health_router(app_version))
    app.include_router(build_articles_router(provide_day_reader), prefix=API_PREFIX)
    if provide_answerer is not None:
        app.include_router(build_brief_chat_router(provide_answerer), prefix=API_PREFIX)
    # / はすべてのパスに当てはまるため、APIを隠さないよう最後に置く
    if frontend_directory is not None:
        app.mount("/", FrontendFiles(frontend_directory))
    return app


# APP_VERSION はビルド時にコミット SHA が埋め込まれる（Dockerfile の production ステージ）
app = create_app(
    app_version=os.environ.get("APP_VERSION", "unknown"),
    access_policy=build_access_policy(
        allowed_emails=os.environ.get("ALLOWED_EMAILS"),
        access_control=os.environ.get("ACCESS_CONTROL"),
    ),
    provide_day_reader=provide_summarized_day_reader,
    # 認証ができるまで本番のAPIサーバーにはキーを渡さず、対話のAPIを無効のままにする
    provide_answerer=build_answerer_provider(os.environ.get("ANTHROPIC_API_KEY")),
    # 本番のイメージだけが画面のファイルを持つ（Dockerfile の production ステージ）
    frontend_directory=resolve_frontend_directory(os.environ.get("FRONTEND_DIRECTORY")),
)
