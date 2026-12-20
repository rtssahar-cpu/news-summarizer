import pytest
from pydantic import ValidationError

from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.interface_adapters.gateways.article_translation_output import ArticleTranslationOutput

ENGLISH = {"title": " Contract signed ", "summary_text": "Overview: A contract was signed.\n"}
HEBREW = {"title": "נחתם חוזה", "summary_text": "סקירה: נחתם חוזה."}


def test_to_entities_converts_each_language() -> None:
    output = ArticleTranslationOutput.model_validate({"english": ENGLISH, "hebrew": HEBREW})

    assert output.to_entities() == (
        ArticleTranslation(
            TranslationLanguage.ENGLISH, "Contract signed", "Overview: A contract was signed."
        ),
        ArticleTranslation(TranslationLanguage.HEBREW, "נחתם חוזה", "סקירה: נחתם חוזה."),
    )


def test_to_entities_covers_every_translation_language() -> None:
    # 言語を増やしたときに、出力のスキーマの追加漏れに気付けるようにする
    output = ArticleTranslationOutput.model_validate({"english": ENGLISH, "hebrew": HEBREW})

    languages = {translation.language for translation in output.to_entities()}

    assert languages == set(TranslationLanguage)


@pytest.mark.parametrize("field", ["title", "summary_text"])
def test_to_entities_rejects_blank_text(field: str) -> None:
    output = ArticleTranslationOutput.model_validate(
        {"english": ENGLISH, "hebrew": {**HEBREW, field: " \n"}}
    )

    with pytest.raises(ValueError, match=field):
        output.to_entities()


def test_missing_language_is_rejected_by_validation() -> None:
    with pytest.raises(ValidationError, match="hebrew"):
        ArticleTranslationOutput.model_validate({"english": ENGLISH})
