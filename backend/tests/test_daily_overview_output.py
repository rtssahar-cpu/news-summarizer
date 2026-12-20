import pytest
from pydantic import ValidationError

from app.interface_adapters.gateways.daily_overview_output import DailyOverviewOutput

TEXT = {"japanese": "契約", "english": "Contract", "hebrew": "חוזה"}


def test_accepts_items_with_source_articles() -> None:
    output = DailyOverviewOutput.model_validate(
        {"items": [{"article_ids": [1, 2], "headline": TEXT, "detail": TEXT}], "conclusion": TEXT}
    )

    assert output.items[0].article_ids == (1, 2)
    assert output.items[0].headline.hebrew == "חוזה"


def test_accepts_day_without_items() -> None:
    output = DailyOverviewOutput.model_validate({"items": [], "conclusion": TEXT})

    assert output.items == ()


def test_missing_language_is_rejected() -> None:
    conclusion = {key: value for key, value in TEXT.items() if key != "hebrew"}

    with pytest.raises(ValidationError, match="hebrew"):
        DailyOverviewOutput.model_validate({"items": [], "conclusion": conclusion})
