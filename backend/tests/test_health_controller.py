from collections.abc import Iterator

from fastapi.testclient import TestClient

from app.frameworks.asgi import create_app
from app.use_cases.access_policy import AllowedEmailsPolicy
from app.use_cases.read_summarized_day import SummarizedDayReader


def unused_day_reader_provider() -> Iterator[SummarizedDayReader]:
    raise AssertionError("/health はユースケースを使わない")
    yield  # ジェネレーター関数にするための到達しない yield


def test_health_check_returns_ok_with_injected_version_even_if_nobody_is_permitted() -> None:
    client = TestClient(
        create_app(
            app_version="test-sha",
            access_policy=AllowedEmailsPolicy([]),
            provide_day_reader=unused_day_reader_provider,
        )
    )

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": "test-sha"}
