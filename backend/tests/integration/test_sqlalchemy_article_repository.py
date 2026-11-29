from dataclasses import replace
from datetime import UTC, datetime

import pytest
from sqlalchemy import Engine, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.entities.article import Article
from app.entities.article_analysis import ArticleAnalysis
from app.entities.category import Category
from app.interface_adapters.gateways.models import ArticleModel
from app.interface_adapters.gateways.sqlalchemy_article_repository import (
    SqlAlchemyArticleRepository,
)
from app.use_cases.errors import ArticleStorageError

pytestmark = pytest.mark.integration

ARTICLE = Article(
    id=None,
    source="mhi",
    url="https://www.mhi.com/jp/news/261016.html",
    title="防衛装備庁と契約を締結",
    body="三菱重工業は、防衛装備庁と契約を締結した。",
    published_at=datetime(2026, 10, 16, tzinfo=UTC),
)
ANALYSIS = ArticleAnalysis(
    summary_text="概要: 防衛装備庁と契約を締結した。",
    matched_categories=(Category.CONTRACTOR_MITSUBISHI_HEAVY, Category.STANDOFF_MISSILE),
    mentions_price=True,
    mentions_israel=False,
)


def test_save_with_analysis_stores_article_and_summary(
    db_session: Session, integration_engine: Engine
) -> None:
    SqlAlchemyArticleRepository(db_session).save_with_analysis(ARTICLE, ANALYSIS)

    # 保存に使ったSessionのキャッシュではなく、DBの値を読むため別のSessionで確認する
    with Session(integration_engine) as verification_session:
        stored = verification_session.scalars(select(ArticleModel)).one()
        assert (stored.source, stored.url, stored.title, stored.body) == (
            ARTICLE.source,
            ARTICLE.url,
            ARTICLE.title,
            ARTICLE.body,
        )
        assert stored.published_at == ARTICLE.published_at
        assert stored.summary is not None
        assert stored.summary.summary_text == ANALYSIS.summary_text
        assert stored.summary.matched_categories == [
            "contractor_mitsubishi_heavy",
            "standoff_missile",
        ]
        assert (stored.summary.mentions_price, stored.summary.mentions_israel) == (True, False)


def test_exists_by_url_reflects_saved_articles(db_session: Session) -> None:
    repository = SqlAlchemyArticleRepository(db_session)
    assert repository.exists_by_url(ARTICLE.url) is False

    repository.save_with_analysis(ARTICLE, ANALYSIS)

    assert repository.exists_by_url(ARTICLE.url) is True


def test_duplicate_url_raises_storage_error_and_session_remains_usable(
    db_session: Session,
) -> None:
    repository = SqlAlchemyArticleRepository(db_session)
    repository.save_with_analysis(ARTICLE, ANALYSIS)

    with pytest.raises(ArticleStorageError) as raised:
        repository.save_with_analysis(replace(ARTICLE, title="別のタイトル"), ANALYSIS)
    # URLの一意制約の違反がDBから実際に返ることを確認する
    assert isinstance(raised.value.__cause__, IntegrityError)

    # ロールバック済みのため、同じSessionで次の記事を保存できる
    other_article = replace(ARTICLE, url="https://www.mhi.com/jp/news/261017.html")
    repository.save_with_analysis(other_article, ANALYSIS)
    assert db_session.scalar(select(func.count()).select_from(ArticleModel)) == 2
