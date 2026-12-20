from unittest.mock import MagicMock, call, create_autospec

import pytest

from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.use_cases.article_translation_repository import (
    ArticleTranslationRepository,
    UntranslatedArticle,
)
from app.use_cases.article_translator import ArticleTranslator
from app.use_cases.errors import (
    ArticleStorageError,
    ArticleTranslationRequestError,
    ArticleTranslationUnavailableError,
)
from app.use_cases.translate_articles import TranslationResult, UntranslatedArticlesTranslator

ARTICLES = (
    UntranslatedArticle(2, "新しい記事", "概要: 新しい要約"),
    UntranslatedArticle(1, "古い記事", "概要: 古い要約"),
)
TRANSLATIONS = (
    ArticleTranslation(TranslationLanguage.ENGLISH, "Title", "Summary"),
    ArticleTranslation(TranslationLanguage.HEBREW, "כותרת", "תקציר"),
)


def make_translator() -> MagicMock:
    translator: MagicMock = create_autospec(ArticleTranslator, instance=True)
    translator.translate.return_value = TRANSLATIONS
    return translator


def make_repository(articles: tuple[UntranslatedArticle, ...] = ARTICLES) -> MagicMock:
    repository: MagicMock = create_autospec(ArticleTranslationRepository, instance=True)
    repository.list_untranslated.return_value = articles
    return repository


def test_run_translates_and_saves_each_article_in_listed_order(
    caplog: pytest.LogCaptureFixture,
) -> None:
    translator, repository = make_translator(), make_repository()
    caplog.set_level("INFO")

    result = UntranslatedArticlesTranslator(translator, repository, max_articles=3).run()

    assert result == TranslationResult(translated_count=2, failed_count=0)
    repository.list_untranslated.assert_called_once_with(3)
    assert translator.translate.call_args_list == [call(article) for article in ARTICLES]
    assert repository.save_translations.call_args_list == [
        call(2, TRANSLATIONS),
        call(1, TRANSLATIONS),
    ]
    assert "translated=2, translation_failed=0" in caplog.text


def test_run_skips_only_the_article_that_cannot_be_translated(
    caplog: pytest.LogCaptureFixture,
) -> None:
    translator, repository = make_translator(), make_repository()
    translator.translate.side_effect = [
        ArticleTranslationUnavailableError(2, "refusal"),
        TRANSLATIONS,
    ]

    result = UntranslatedArticlesTranslator(translator, repository).run()

    assert result == TranslationResult(translated_count=1, failed_count=1)
    repository.save_translations.assert_called_once_with(1, TRANSLATIONS)
    assert [record.levelname for record in caplog.records] == ["WARNING"]
    assert "refusal" in caplog.text


def test_run_does_not_call_translator_when_every_article_is_translated() -> None:
    translator = make_translator()

    result = UntranslatedArticlesTranslator(translator, make_repository(articles=())).run()

    assert result == TranslationResult(translated_count=0, failed_count=0)
    translator.translate.assert_not_called()


def test_run_aborts_when_translation_request_is_rejected() -> None:
    translator, repository = make_translator(), make_repository()
    translator.translate.side_effect = ArticleTranslationRequestError("認証エラー")

    with pytest.raises(ArticleTranslationRequestError):
        UntranslatedArticlesTranslator(translator, repository).run()
    translator.translate.assert_called_once()
    repository.save_translations.assert_not_called()


def test_run_aborts_when_translations_cannot_be_saved() -> None:
    translator, repository = make_translator(), make_repository()
    repository.save_translations.side_effect = ArticleStorageError("接続できません")

    with pytest.raises(ArticleStorageError):
        UntranslatedArticlesTranslator(translator, repository).run()
    translator.translate.assert_called_once()
