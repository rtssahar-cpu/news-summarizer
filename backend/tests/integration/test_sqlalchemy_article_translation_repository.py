from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import Engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.entities.article_translation import ArticleTranslation, TranslationLanguage
from app.interface_adapters.gateways.models import (
    ArticleModel,
    ArticleTranslationModel,
    SummaryModel,
)
from app.interface_adapters.gateways.sqlalchemy_article_translation_repository import (
    SqlAlchemyArticleTranslationRepository,
)
from app.use_cases.article_translation_repository import UntranslatedArticle
from app.use_cases.errors import ArticleStorageError

pytestmark = pytest.mark.integration

SUMMARIZED_AT = datetime(2026, 10, 28, tzinfo=UTC)
ENGLISH = ArticleTranslation(TranslationLanguage.ENGLISH, "Contract signed", "Overview: signed")
HEBREW = ArticleTranslation(TranslationLanguage.HEBREW, "נחתם חוזה", "סקירה: נחתם")


def store_article(session: Session, url: str, summarized_at: datetime | None) -> int:
    """記事を保存してidを返す。`summarized_at` が `None` なら要約のない記事にする。"""
    article = ArticleModel(
        source="mod", url=url, title=f"記事 {url}", body="本文", published_at=SUMMARIZED_AT
    )
    if summarized_at is not None:
        article.summary = SummaryModel(
            summary_text=f"要約 {url}",
            matched_categories=[],
            mentions_price=False,
            mentions_israel=False,
            created_at=summarized_at,
        )
    session.add(article)
    session.commit()
    return article.id


def test_list_untranslated_returns_newest_summarized_articles_up_to_limit(
    db_session: Session,
) -> None:
    one_day = timedelta(days=1)
    newest = store_article(db_session, "newest", SUMMARIZED_AT + one_day)
    store_article(db_session, "oldest", SUMMARIZED_AT - one_day)
    same_time_first = store_article(db_session, "same-time-first", SUMMARIZED_AT)
    same_time_second = store_article(db_session, "same-time-second", SUMMARIZED_AT)

    articles = SqlAlchemyArticleTranslationRepository(db_session).list_untranslated(limit=3)

    assert articles == (
        UntranslatedArticle(newest, "記事 newest", "要約 newest"),
        UntranslatedArticle(same_time_second, "記事 same-time-second", "要約 same-time-second"),
        UntranslatedArticle(same_time_first, "記事 same-time-first", "要約 same-time-first"),
    )


def test_list_untranslated_excludes_translated_and_unsummarized_articles(
    db_session: Session,
) -> None:
    translated = store_article(db_session, "translated", SUMMARIZED_AT)
    untranslated = store_article(db_session, "untranslated", SUMMARIZED_AT)
    store_article(db_session, "unsummarized", None)
    repository = SqlAlchemyArticleTranslationRepository(db_session)
    repository.save_translations(translated, (ENGLISH, HEBREW))

    articles = repository.list_untranslated(limit=10)

    assert [article.article_id for article in articles] == [untranslated]


def test_save_translations_stores_every_language(
    db_session: Session, integration_engine: Engine
) -> None:
    article_id = store_article(db_session, "article", SUMMARIZED_AT)

    SqlAlchemyArticleTranslationRepository(db_session).save_translations(
        article_id, (ENGLISH, HEBREW)
    )

    # 保存に使ったSessionのキャッシュではなく、DBの値を読むため別のSessionで確認する
    with Session(integration_engine) as verification_session:
        rows = verification_session.scalars(
            select(ArticleTranslationModel).order_by(ArticleTranslationModel.language)
        ).all()
        assert [(row.article_id, row.language, row.title, row.summary_text) for row in rows] == [
            (article_id, "en", ENGLISH.title, ENGLISH.summary_text),
            (article_id, "he", HEBREW.title, HEBREW.summary_text),
        ]


def test_failed_save_stores_no_language_and_session_remains_usable(
    db_session: Session, integration_engine: Engine
) -> None:
    article_id = store_article(db_session, "article", SUMMARIZED_AT)
    repository = SqlAlchemyArticleTranslationRepository(db_session)
    # ヘブライ語だけが保存済みの状態を作り、2言語の保存を途中で失敗させる
    repository.save_translations(article_id, (HEBREW,))
    db_session.expunge_all()

    with pytest.raises(ArticleStorageError) as raised:
        repository.save_translations(article_id, (ENGLISH, HEBREW))
    assert isinstance(raised.value.__cause__, IntegrityError)

    with Session(integration_engine) as verification_session:
        languages = verification_session.scalars(select(ArticleTranslationModel.language)).all()
        assert languages == ["he"]

    other_article_id = store_article(db_session, "other", SUMMARIZED_AT)
    repository.save_translations(other_article_id, (ENGLISH, HEBREW))
    assert repository.list_untranslated(limit=10) == ()
