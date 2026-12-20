from typing import Protocol

from app.entities.article_translation import ArticleTranslation
from app.use_cases.article_translation_repository import UntranslatedArticle


class ArticleTranslator(Protocol):
    """記事のタイトルと要約を、AIで翻訳先の全言語に訳すポート。

    実装はinterface_adapters層のgatewayが担い、ユースケースにはこのProtocolを通じて注入する。
    """

    def translate(self, article: UntranslatedArticle) -> tuple[ArticleTranslation, ...]:
        """1記事を訳した結果を、`TranslationLanguage` の全言語分まとめて返す。

        Raises:
            ArticleTranslationUnavailableError: その記事を翻訳できない場合（APIの一時的な障害、
                応答の拒否・出力上限への到達等）。呼び出し元は記事をスキップする。
            ArticleTranslationRequestError: 翻訳サービスがリクエスト自体を受け付けない場合
                （認証エラー、不正なリクエスト等）。設定やコードの修正が必要。
        """
        ...
