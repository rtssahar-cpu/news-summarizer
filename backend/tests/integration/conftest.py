"""総合テスト（実DB）の共通の fixture。

`TEST_DATABASE_URL`（例: `postgresql+psycopg://user:pass@localhost:5432/newssummarizer_test`）の
DBに接続する。テストのたびにデータを消すため、開発用のDBを誤って指定しないよう、
DB名が `_test` で終わらない場合は失敗させる。
マイグレーション（`alembic upgrade head`）は事前に済ませておくこと。
"""

import os
from collections.abc import Iterator

import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session

TEST_DATABASE_NAME_SUFFIX = "_test"


def build_test_engine() -> Engine:
    database_url = os.environ.get("TEST_DATABASE_URL")
    if not database_url:
        pytest.fail("総合テストには環境変数 TEST_DATABASE_URL が必要です")
    engine = create_engine(database_url)
    database_name = engine.url.database or ""
    if not database_name.endswith(TEST_DATABASE_NAME_SUFFIX):
        engine.dispose()
        pytest.fail(
            f"テスト用のDB名は {TEST_DATABASE_NAME_SUFFIX} で終わる必要があります: {database_name}"
        )
    return engine


@pytest.fixture(scope="session")
def integration_engine() -> Iterator[Engine]:
    engine = build_test_engine()
    yield engine
    engine.dispose()


@pytest.fixture
def db_session(integration_engine: Engine) -> Iterator[Session]:
    # 前のテストが途中で落ちてもデータが残らないよう、後ではなく前に消す
    with integration_engine.begin() as connection:
        connection.execute(
            text(
                "TRUNCATE articles, summaries, article_translations, daily_overviews "
                "RESTART IDENTITY CASCADE"
            )
        )
    with Session(integration_engine) as session:
        yield session
