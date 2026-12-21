from pathlib import Path

from fastapi.staticfiles import StaticFiles
from starlette.responses import Response
from starlette.types import Scope


class FrontendFiles(StaticFiles):
    """画面のファイル（フロントエンドのビルドの結果）を配信する。`/` では index.html を返す。

    ブラウザに毎回確かめさせる（`no-cache`。変わっていなければ304で本文は送らない）。
    指定しないと、デプロイの後も古い index.html が使われ、もうないJavaScriptを読みに行って
    画面が真っ白になることがある。
    """

    def __init__(self, directory: Path) -> None:
        super().__init__(directory=directory, html=True)

    async def get_response(self, path: str, scope: Scope) -> Response:
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response
