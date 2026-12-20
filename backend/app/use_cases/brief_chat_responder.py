from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from enum import StrEnum
from typing import Protocol

from app.use_cases.article_summary_reader import SummarizedArticle


class ChatRole(StrEnum):
    USER = "user"
    ASSISTANT = "assistant"


class ChatModel(StrEnum):
    """回答に使うAIのモデル（下ほど高性能で、料金が高い）。"""

    HAIKU = "haiku"
    SONNET = "sonnet"
    OPUS = "opus"


class ThinkingEffort(StrEnum):
    """AIが回答の前に考える量（下ほどよく考えるが、待ち時間が長く、料金が高い）。"""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class UserLanguage(StrEnum):
    """利用者が画面で選んでいる言語。値は言語コード。"""

    JAPANESE = "ja"
    ENGLISH = "en"
    HEBREW = "he"


@dataclass(frozen=True)
class AnswerSettings:
    """利用者が画面で選んだ、回答のしかたの設定。

    回答は質問と同じ言語にし、`language` は質問の言語が分からないときの回答と、
    記事のタイトルの表記（画面の見出しと揃える）に使う。
    """

    model: ChatModel
    effort: ThinkingEffort
    language: UserLanguage


@dataclass(frozen=True)
class ChatMessage:
    """対話の発言1件（利用者の質問、またはAIの回答）。"""

    role: ChatRole
    text: str


@dataclass(frozen=True)
class DailyBrief:
    """対話の対象となる、ある日（JST）に要約した記事の一覧。"""

    day: date
    articles: tuple[SummarizedArticle, ...]


class BriefChatResponder(Protocol):
    """ブリーフについての質問にAIで答えるポート。

    実装はinterface_adapters層のgatewayが担い、ユースケースにはこのProtocolを通じて注入する。
    """

    def stream_answer(
        self,
        brief: DailyBrief,
        history: tuple[ChatMessage, ...],
        question: str,
        settings: AnswerSettings,
    ) -> Iterator[str]:
        """`question` への回答を `settings` に従って作り、生成された順に少しずつ返す。

        返した文字列をすべてつなげると、回答の全文になる。

        `history` はこれまでの発言を古い順に並べたもので、`question` は含まない。
        以下の例外は、呼び出し時だけでなく回答を読み進めている途中にも送出され得る。

        Raises:
            BriefChatUnavailableError: 回答できない場合（APIの一時的な障害、応答の拒否等）。
            BriefChatRequestError: AIのサービスがリクエスト自体を受け付けない場合
                （認証エラー、不正なリクエスト等）。設定やコードの修正が必要。
        """
        ...
