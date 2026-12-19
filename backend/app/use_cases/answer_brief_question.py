from collections.abc import Iterator
from datetime import date

from app.use_cases.brief_chat_responder import (
    AnswerSettings,
    BriefChatResponder,
    ChatMessage,
    DailyBrief,
)
from app.use_cases.errors import BriefNotFoundError
from app.use_cases.list_summarized_articles import SummarizedArticleLister


class BriefQuestionAnswerer:
    """指定した日（JST）のブリーフをもとに、利用者の質問に答えるユースケース。"""

    def __init__(self, lister: SummarizedArticleLister, responder: BriefChatResponder) -> None:
        self._lister = lister
        self._responder = responder

    def answer(
        self, day: date, history: tuple[ChatMessage, ...], question: str, settings: AnswerSettings
    ) -> Iterator[str]:
        """`day` の要約一覧をもとにした回答を `settings` に従って作り、生成された順に少しずつ返す。

        要約の読み出しは、回答を読み進める前（この関数の呼び出し時）に済ませる。
        記事がない・DBを読めないといったエラーを、応答を返し始める前に呼び出し元へ伝えるため。

        Raises:
            BriefNotFoundError: その日に要約した記事がない場合（AIは呼び出さない）。
            ArticleStorageError: 保存先にアクセスできない場合。
            BriefChatUnavailableError: 回答できない場合。回答の途中にも送出され得る。
            BriefChatRequestError: AIのサービスがリクエスト自体を受け付けない場合。同上。
        """
        articles = self._lister.list_for(day)
        if not articles:
            raise BriefNotFoundError(day)
        return self._responder.stream_answer(DailyBrief(day, articles), history, question, settings)
