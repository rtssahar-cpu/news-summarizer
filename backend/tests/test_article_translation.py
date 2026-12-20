import dataclasses

import pytest

from app.entities.article_translation import ArticleTranslation, TranslationLanguage


def test_article_translation_is_immutable() -> None:
    translation = ArticleTranslation(TranslationLanguage.ENGLISH, "Contract", "Overview: signed")

    with pytest.raises(dataclasses.FrozenInstanceError):
        translation.title = "rewritten"  # type: ignore[misc]


@pytest.mark.parametrize("blank", ["", "  \n"])
def test_article_translation_rejects_blank_title(blank: str) -> None:
    with pytest.raises(ValueError, match="title"):
        ArticleTranslation(TranslationLanguage.ENGLISH, blank, "Overview: signed")


@pytest.mark.parametrize("blank", ["", "  \n"])
def test_article_translation_rejects_blank_summary(blank: str) -> None:
    with pytest.raises(ValueError, match="summary_text"):
        ArticleTranslation(TranslationLanguage.HEBREW, "חוזה", blank)
