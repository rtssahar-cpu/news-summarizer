from typing import Protocol

from app.entities.daily_overview import DailyOverview
from app.use_cases.brief_chat_responder import DailyBrief


class DailyOverviewGenerator(Protocol):
    """ある日の全記事の要約から、今日の要点をAIで作るポート。

    実装はinterface_adapters層のgatewayが担い、ユースケースにはこのProtocolを通じて注入する。
    """

    def generate(self, brief: DailyBrief) -> DailyOverview:
        """`brief` の記事から、全言語の要点をまとめて作る。

        返す要点の `article_ids` は、`brief` にある記事のidだけになる。

        Raises:
            DailyOverviewUnavailableError: 要点を作れない場合（APIの一時的な障害、
                応答の拒否・出力上限への到達等）。
            DailyOverviewRequestError: AIのサービスがリクエスト自体を受け付けない場合
                （認証エラー、不正なリクエスト等）。設定やコードの修正が必要。
        """
        ...
