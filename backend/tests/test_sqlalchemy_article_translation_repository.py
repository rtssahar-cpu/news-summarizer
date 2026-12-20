from unittest.mock import MagicMock, create_autospec

import pytest
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.interface_adapters.gateways.sqlalchemy_article_translation_repository import (
    SqlAlchemyArticleTranslationRepository,
)
from app.use_cases.errors import ArticleStorageError

TRANSLATIONS = (
    ArticleTranslation(TranslationLanguage.ENGLISH, "Contract signed", "Overview: signed"),
    ArticleTranslation(TranslationLanguage.HEBREW, "נחתם חוזה", "סקירה: נחתם"),
)


def make_session() -> MagicMock:
    session: MagicMock = create_autospec(Session, instance=True)
    return session


def test_list_untranslated_converts_database_error_to_storage_error() -> None:
    session = make_session()
    error = OperationalError("SELECT", {}, Exception("connection refused"))
    session.execute.side_effect = error

    with pytest.raises(ArticleStorageError) as exc_info:
        SqlAlchemyArticleTranslationRepository(session).list_untranslated(limit=10)

    assert exc_info.value.__cause__ is error


def test_save_translations_adds_all_languages_and_commits_once() -> None:
    session = make_session()

    SqlAlchemyArticleTranslationRepository(session).save_translations(7, TRANSLATIONS)

    saved = session.add_all.call_args.args[0]
    assert [(row.article_id, row.language, row.title, row.summary_text) for row in saved] == [
        (7, "en", "Contract signed", "Overview: signed"),
        (7, "he", "נחתם חוזה", "סקירה: נחתם"),
    ]
    session.commit.assert_called_once_with()
    session.rollback.assert_not_called()


def test_save_translations_rolls_back_and_converts_database_error() -> None:
    session = make_session()
    error = IntegrityError("INSERT", {}, Exception("duplicate key"))
    session.commit.side_effect = error

    with pytest.raises(ArticleStorageError) as exc_info:
        SqlAlchemyArticleTranslationRepository(session).save_translations(7, TRANSLATIONS)

    assert exc_info.value.__cause__ is error
    session.rollback.assert_called_once_with()
