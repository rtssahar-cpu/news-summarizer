import logging

from fastapi import status
from fastapi.responses import JSONResponse
from starlette.datastructures import Headers
from starlette.types import ASGIApp, Receive, Scope, Send

from app.use_cases.access_policy import AccessPolicy

logger = logging.getLogger(__name__)

# Container Apps の組み込みの認証機能が、ログインした人の情報を入れて渡すヘッダー
SIGNED_IN_USER_HEADER = "X-MS-CLIENT-PRINCIPAL-NAME"
# デプロイ後の確認がログインなしで呼ぶため、照合の対象から外す
PUBLIC_PATHS = frozenset({"/health"})
ACCESS_DENIED_DETAIL = "このアプリを使う権限がありません"


class AccessControlMiddleware:
    """使わせてよい人以外のリクエストを、ルーターに渡す前に403で拒否する。

    ルーターごとに付けると、付け忘れた所を誰でも使えてしまうため、アプリ全体に掛ける
    （`/docs` なども拒否する）。
    対話の回答を溜めずに少しずつ返せるよう、`BaseHTTPMiddleware` ではなくASGIのまま書く。
    """

    def __init__(self, app: ASGIApp, access_policy: AccessPolicy) -> None:
        self._app = app
        self._access_policy = access_policy

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        # lifespan はサーバーの起動・終了の通知で、リクエストではない
        if scope["type"] == "lifespan" or self._is_permitted(scope):
            await self._app(scope, receive, send)
            return
        response = JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN, content={"detail": ACCESS_DENIED_DETAIL}
        )
        await response(scope, receive, send)

    def _is_permitted(self, scope: Scope) -> bool:
        if scope["path"] in PUBLIC_PATHS:
            return True
        email = Headers(scope=scope).get(SIGNED_IN_USER_HEADER)
        if self._access_policy.permits(email):
            return True
        # メールアドレスは個人情報のため、ログに出さない
        reason = "ログインの情報がない" if email is None else "許可の一覧にない"
        logger.info("アクセスを拒否しました（%s）", reason)
        return False
