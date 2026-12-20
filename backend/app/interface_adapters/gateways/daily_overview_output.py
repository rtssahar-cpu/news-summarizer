from pydantic import BaseModel, ConfigDict


class LocalizedTextOutput(BaseModel):
    """同じ内容を3言語で書いた文。"""

    model_config = ConfigDict(frozen=True)

    japanese: str
    english: str
    hebrew: str


class OverviewItemOutput(BaseModel):
    """要点の1項目。元にした記事は言語によらず同じになるよう、項目に1つだけ持たせる。"""

    model_config = ConfigDict(frozen=True)

    article_ids: tuple[int, ...]
    headline: LocalizedTextOutput
    detail: LocalizedTextOutput


class DailyOverviewOutput(BaseModel):
    """Claude APIの構造化出力のスキーマ（1回の呼び出しで全言語の要点をまとめて作らせる）。

    結論を、選んだ項目を踏まえて書かせるため、`items` を先に置く。
    """

    model_config = ConfigDict(frozen=True)

    items: tuple[OverviewItemOutput, ...]
    conclusion: LocalizedTextOutput
