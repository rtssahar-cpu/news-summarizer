import dataclasses

import pytest

from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem

TEXT = LocalizedText(japanese="契約を締結", english="Contract signed", hebrew="נחתם חוזה")


def test_daily_overview_is_immutable() -> None:
    overview = DailyOverview(conclusion=TEXT, items=())

    with pytest.raises(dataclasses.FrozenInstanceError):
        overview.items = ()  # type: ignore[misc]


def test_daily_overview_allows_day_without_items() -> None:
    assert DailyOverview(conclusion=TEXT, items=()).items == ()


@pytest.mark.parametrize("blank", ["", "  \n"])
@pytest.mark.parametrize("language", ["japanese", "english", "hebrew"])
def test_localized_text_rejects_blank_in_any_language(language: str, blank: str) -> None:
    with pytest.raises(ValueError, match=language):
        dataclasses.replace(TEXT, **{language: blank})


def test_overview_item_rejects_empty_article_ids() -> None:
    with pytest.raises(ValueError, match="article_ids must not be empty"):
        OverviewItem(article_ids=(), headline=TEXT, detail=TEXT)


def test_overview_item_rejects_duplicate_article_ids() -> None:
    with pytest.raises(ValueError, match="duplicates"):
        OverviewItem(article_ids=(7, 7), headline=TEXT, detail=TEXT)
