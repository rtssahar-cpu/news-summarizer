from datetime import date, datetime
from typing import Any

from sqlalchemy import ARRAY, Boolean, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.interface_adapters.gateways.base import Base


class ArticleModel(Base):
    __tablename__ = "articles"

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(String(50))
    url: Mapped[str] = mapped_column(String(2048), unique=True)
    title: Mapped[str] = mapped_column(String(500))
    body: Mapped[str] = mapped_column(Text)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    summary: Mapped["SummaryModel | None"] = relationship(back_populates="article", uselist=False)
    translations: Mapped[list["ArticleTranslationModel"]] = relationship(
        order_by="ArticleTranslationModel.language"
    )


class SummaryModel(Base):
    __tablename__ = "summaries"

    id: Mapped[int] = mapped_column(primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id"), unique=True)
    summary_text: Mapped[str] = mapped_column(Text)
    matched_categories: Mapped[list[str]] = mapped_column(ARRAY(String(50)))
    mentions_price: Mapped[bool] = mapped_column(Boolean)
    mentions_israel: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    article: Mapped["ArticleModel"] = relationship(back_populates="summary")


class ArticleTranslationModel(Base):
    """記事のタイトルと要約の翻訳。1記事・1言語につき1行で、翻訳がない記事には行がない。"""

    __tablename__ = "article_translations"

    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id"), primary_key=True)
    language: Mapped[str] = mapped_column(String(10), primary_key=True)
    # 訳したタイトルは原文より長くなるため、articles.title のような文字数の上限を設けない
    title: Mapped[str] = mapped_column(Text)
    summary_text: Mapped[str] = mapped_column(Text)


class DailyOverviewModel(Base):
    """今日の要点。1日（JST）につき1行で、要点がない日には行がない。

    常に1日分をまとめて読み書きするため、3言語の文と項目はJSONのまま1行に持つ。
    """

    __tablename__ = "daily_overviews"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    conclusion: Mapped[dict[str, str]] = mapped_column(JSONB)
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
