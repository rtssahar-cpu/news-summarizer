from pydantic import BaseModel, ConfigDict

from app.entities.article_translation import ArticleTranslation, TranslationLanguage


class TranslatedTextOutput(BaseModel):
    """1つの言語に訳したタイトルと要約。"""

    model_config = ConfigDict(frozen=True)

    title: str
    summary_text: str

    def to_entity(self, language: TranslationLanguage) -> ArticleTranslation:
        return ArticleTranslation(
            language=language,
            title=self.title.strip(),
            summary_text=self.summary_text.strip(),
        )


class ArticleTranslationOutput(BaseModel):
    """Claude APIの構造化出力のスキーマ（1回の呼び出しで全言語をまとめて訳させる）。

    言語ごとに必須の項目を持たせ、一部の言語だけの応答を検証で弾く。
    """

    model_config = ConfigDict(frozen=True)

    english: TranslatedTextOutput
    hebrew: TranslatedTextOutput

    def to_entities(self) -> tuple[ArticleTranslation, ...]:
        """全言語の翻訳をエンティティに変換する。

        Raises:
            ValueError: タイトルか要約が空の言語がある場合（`ArticleTranslation` の検証による）。
        """
        return (
            self.english.to_entity(TranslationLanguage.ENGLISH),
            self.hebrew.to_entity(TranslationLanguage.HEBREW),
        )
