from collections.abc import Set as AbstractSet

from pydantic import BaseModel, ConfigDict

from app.entities.daily_overview import DailyOverview, LocalizedText, OverviewItem


class LocalizedTextOutput(BaseModel):
    """同じ内容を3言語で書いた文。"""

    model_config = ConfigDict(frozen=True)

    japanese: str
    english: str
    hebrew: str

    def to_entity(self) -> LocalizedText:
        return LocalizedText(
            japanese=self.japanese.strip(),
            english=self.english.strip(),
            hebrew=self.hebrew.strip(),
        )


class OverviewItemOutput(BaseModel):
    """要点の1項目。元にした記事は言語によらず同じになるよう、項目に1つだけ持たせる。"""

    model_config = ConfigDict(frozen=True)

    article_ids: tuple[int, ...]
    headline: LocalizedTextOutput
    detail: LocalizedTextOutput

    def to_entity(self, known_article_ids: AbstractSet[int]) -> OverviewItem | None:
        """`known_article_ids` にないidと重複を除いて変換する。1つも残らなければ `None` を返す。"""
        article_ids = tuple(
            article_id
            for article_id in dict.fromkeys(self.article_ids)
            if article_id in known_article_ids
        )
        if not article_ids:
            return None
        return OverviewItem(
            article_ids=article_ids,
            headline=self.headline.to_entity(),
            detail=self.detail.to_entity(),
        )


class DailyOverviewOutput(BaseModel):
    """Claude APIの構造化出力のスキーマ（1回の呼び出しで全言語の要点をまとめて作らせる）。

    結論を、選んだ項目を踏まえて書かせるため、`items` を先に置く。
    """

    model_config = ConfigDict(frozen=True)

    items: tuple[OverviewItemOutput, ...]
    conclusion: LocalizedTextOutput

    def to_entity(self, known_article_ids: AbstractSet[int]) -> DailyOverview:
        """要点のエンティティに変換する。元にした記事が `known_article_ids` に1つもない項目は外す。

        Raises:
            ValueError: 空の文がある場合（`LocalizedText` の検証による）。
        """
        items = (item.to_entity(known_article_ids) for item in self.items)
        return DailyOverview(
            conclusion=self.conclusion.to_entity(),
            items=tuple(item for item in items if item is not None),
        )

    def find_unknown_article_ids(self, known_article_ids: AbstractSet[int]) -> tuple[int, ...]:
        """項目が挙げた記事のidのうち、`known_article_ids` にないものを返す。"""
        article_ids = {article_id for item in self.items for article_id in item.article_ids}
        return tuple(sorted(article_ids - known_article_ids))
