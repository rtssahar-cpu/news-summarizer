from app.use_cases.access_policy import (
    AccessPolicy,
    AllowedEmailsPolicy,
    UnrestrictedAccessPolicy,
)


def build_access_policy(allowed_emails: str | None, access_control: str | None) -> AccessPolicy:
    """環境変数 `ALLOWED_EMAILS`（カンマ区切り）と `ACCESS_CONTROL` から、使える人の決め方を作る。

    照合しないのは、一覧がなく、かつ `ACCESS_CONTROL` が `disabled` のときだけ。
    それ以外は、設定漏れや書き間違いがあっても誰でも使える状態にならないよう、一覧と照合する。
    """
    if not allowed_emails and access_control == "disabled":
        return UnrestrictedAccessPolicy()
    return AllowedEmailsPolicy((allowed_emails or "").split(","))
