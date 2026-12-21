from collections.abc import Iterable
from typing import Protocol


class AccessPolicy(Protocol):
    """ログインした人に、アプリを使わせてよいかを決める。"""

    def permits(self, email: str | None) -> bool:
        """`email` はログインした人のメールアドレス。ログインしていなければ `None`。"""
        ...


class AllowedEmailsPolicy:
    """許可の一覧にあるメールアドレスの人だけに使わせる。一覧が空なら全員を拒否する。"""

    def __init__(self, allowed_emails: Iterable[str]) -> None:
        normalized_emails = (_normalize_email(email) for email in allowed_emails)
        # 空文字を一覧に残すと、メールアドレスが空の人を許可してしまう
        self._allowed_emails = frozenset(email for email in normalized_emails if email)

    def permits(self, email: str | None) -> bool:
        return email is not None and _normalize_email(email) in self._allowed_emails


class UnrestrictedAccessPolicy:
    """照合せず、全員に使わせる。ログインの仕組みがないローカル開発だけで使う。"""

    def permits(self, email: str | None) -> bool:
        return True


def _normalize_email(email: str) -> str:
    return email.strip().lower()
