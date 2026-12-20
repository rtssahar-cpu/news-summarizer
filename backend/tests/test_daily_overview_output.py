import pytest
from pydantic import ValidationError

from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem
from app.interface_adapters.gateways.daily_overview_output import DailyOverviewOutput

TEXT = {"japanese": "契約", "english": "Contract", "hebrew": "חוזה"}
TEXT_ENTITY = LocalizedText(japanese="契約", english="Contract", hebrew="חוזה")


def make_output(*article_ids_of_items: list[int]) -> DailyOverviewOutput:
    items = [
        {"article_ids": article_ids, "headline": TEXT, "detail": TEXT}
        for article_ids in article_ids_of_items
    ]
    return DailyOverviewOutput.model_validate({"items": items, "conclusion": TEXT})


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


def test_to_entity_strips_surrounding_whitespace() -> None:
    padded = {key: f" {value}\n" for key, value in TEXT.items()}
    output = DailyOverviewOutput.model_validate({"items": [], "conclusion": padded})

    assert output.to_entity(frozenset()) == DailyOverview(conclusion=TEXT_ENTITY, items=())


def test_to_entity_removes_unknown_and_duplicate_article_ids_in_order() -> None:
    overview = make_output([2, 999, 1, 2]).to_entity(frozenset({1, 2}))

    assert overview.items == (OverviewItem((2, 1), TEXT_ENTITY, TEXT_ENTITY),)


def test_to_entity_drops_only_items_without_known_articles() -> None:
    overview = make_output([1], [999], [], [2]).to_entity(frozenset({1, 2}))

    assert [item.article_ids for item in overview.items] == [(1,), (2,)]
    assert overview.conclusion == TEXT_ENTITY


def test_to_entity_rejects_blank_text() -> None:
    output = DailyOverviewOutput.model_validate(
        {"items": [], "conclusion": {**TEXT, "english": " "}}
    )

    with pytest.raises(ValueError, match="english must not be blank"):
        output.to_entity(frozenset())


def test_find_unknown_article_ids_returns_each_id_once() -> None:
    output = make_output([1, 999], [999, 50])

    assert output.find_unknown_article_ids(frozenset({1})) == (50, 999)
