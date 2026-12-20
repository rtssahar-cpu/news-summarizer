from dataclasses import dataclass
from enum import StrEnum


class TranslationLanguage(StrEnum):
    """記事のタイトルと要約の翻訳先の言語（原文の日本語は含めない）。値は言語コードで、DBに保存する。"""

    ENGLISH = "en"
    HEBREW = "he"


@dataclass(frozen=True)
class ArticleTranslation:
    """1記事のタイトルと要約を、1つの言語に訳したもの。"""

    language: TranslationLanguage
    title: str
    summary_text: str

    def __post_init__(self) -> None:
        if not self.title.strip():
            raise ValueError("title must not be blank")
        if not self.summary_text.strip():
            raise ValueError("summary_text must not be blank")
