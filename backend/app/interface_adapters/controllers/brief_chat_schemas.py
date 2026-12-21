from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.use_cases.brief_chat_responder import (
    AnswerSettings,
    ChatMessage,
    ChatModel,
    ChatRole,
    ThinkingEffort,
    UserLanguage,
)

# 1回の質問にかかる料金を抑えるための上限
MAX_QUESTION_LENGTH = 1_000
MAX_HISTORY_MESSAGES = 20
# AIの長い回答も履歴として送り返されるため、質問より長くする
MAX_HISTORY_TEXT_LENGTH = 10_000


class ChatMessageRequest(BaseModel):
    """これまでの会話の発言1件。"""

    model_config = ConfigDict(frozen=True)

    role: ChatRole
    text: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_HISTORY_TEXT_LENGTH),
    ]


class BriefChatRequest(BaseModel):
    """`POST /api/briefs/{date}/chat` のリクエスト。"""

    model_config = ConfigDict(frozen=True)

    question: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_QUESTION_LENGTH),
    ]
    history: Annotated[tuple[ChatMessageRequest, ...], Field(max_length=MAX_HISTORY_MESSAGES)] = ()
    model: ChatModel = ChatModel.SONNET
    effort: ThinkingEffort = ThinkingEffort.LOW
    language: UserLanguage = UserLanguage.JAPANESE

    @model_validator(mode="after")
    def check_history_consists_of_question_and_answer_pairs(self) -> Self:
        roles = [message.role for message in self.history]
        pair_count = len(roles) // 2
        if roles != [ChatRole.USER, ChatRole.ASSISTANT] * pair_count:
            raise ValueError("historyは、質問（user）と回答（assistant）の組を古い順に並べること")
        return self

    def to_history(self) -> tuple[ChatMessage, ...]:
        return tuple(ChatMessage(message.role, message.text) for message in self.history)

    def to_settings(self) -> AnswerSettings:
        return AnswerSettings(self.model, self.effort, self.language)
