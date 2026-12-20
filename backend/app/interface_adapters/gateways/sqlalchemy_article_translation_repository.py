from sqlalchemy import exists, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.entities.article_translation import ArticleTranslation
from app.interface_adapters.gateways.models import (
    ArticleModel,
    ArticleTranslationModel,
    SummaryModel,
)
from app.use_cases.article_translation_repository import UntranslatedArticle
from app.use_cases.errors import ArticleStorageError


class SqlAlchemyArticleTranslationRepository:
    """SQLAlchemyのSessionを使って翻訳をDBに保存する `ArticleTranslationRepository` の実装。

    Sessionの生成・破棄は呼び出し元（frameworks層）が担い、このクラスには注入する。
    """

    def __init__(self, session: Session) -> None:
        self._session = session

    def list_untranslated(self, limit: int) -> tuple[UntranslatedArticle, ...]:
        # 長い本文（最大20万文字）を読み出さないよう、必要な列だけを選ぶ
        statement = (
            select(ArticleModel.id, ArticleModel.title, SummaryModel.summary_text)
            .join(SummaryModel, SummaryModel.article_id == ArticleModel.id)
            .where(~exists().where(ArticleTranslationModel.article_id == ArticleModel.id))
            .order_by(SummaryModel.created_at.desc(), ArticleModel.id.desc())
            .limit(limit)
        )
        try:
            rows = self._session.execute(statement).all()
        except SQLAlchemyError as error:
            raise ArticleStorageError("翻訳がない記事を読み出せません") from error
        return tuple(UntranslatedArticle(row.id, row.title, row.summary_text) for row in rows)

    def save_translations(
        self, article_id: int, translations: tuple[ArticleTranslation, ...]
    ) -> None:
        models = [
            ArticleTranslationModel(
                article_id=article_id,
                language=translation.language.value,
                title=translation.title,
                summary_text=translation.summary_text,
            )
            for translation in translations
        ]
        try:
            self._session.add_all(models)
            self._session.commit()
        except SQLAlchemyError as error:
            self._session.rollback()
            raise ArticleStorageError(f"記事の翻訳を保存できません: id={article_id}") from error
