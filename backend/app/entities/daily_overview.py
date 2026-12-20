from dataclasses import dataclass


@dataclass(frozen=True)
class LocalizedText:
    """同じ内容を、画面で選べる3つの言語で書いた文。"""

    japanese: str
    english: str
    hebrew: str

    def __post_init__(self) -> None:
        if not self.japanese.strip():
            raise ValueError("japanese must not be blank")
        if not self.english.strip():
            raise ValueError("english must not be blank")
        if not self.hebrew.strip():
            raise ValueError("hebrew must not be blank")


@dataclass(frozen=True)
class OverviewItem:
    """今日の要点の1項目。`article_ids` は元にした記事で、画面で記事へのリンクにする。"""

    article_ids: tuple[int, ...]
    headline: LocalizedText
    detail: LocalizedText

    def __post_init__(self) -> None:
        if not self.article_ids:
            raise ValueError("article_ids must not be empty")
        if len(set(self.article_ids)) != len(self.article_ids):
            raise ValueError("article_ids must not contain duplicates")


@dataclass(frozen=True)
class DailyOverview:
    """今日の要点（ある日の記事全体の要約）。

    読者が知っておく必要のある記事がない日は、`items` が空で `conclusion` だけになる。
    """

    conclusion: LocalizedText
    items: tuple[OverviewItem, ...]
