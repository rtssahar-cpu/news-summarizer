import pytest

from app.use_cases.access_policy import AllowedEmailsPolicy, UnrestrictedAccessPolicy


@pytest.mark.parametrize(
    "email", ["family@example.com", "Family@Example.com", " family@example.com "]
)
def test_listed_email_is_permitted_ignoring_case_and_spaces(email: str) -> None:
    assert AllowedEmailsPolicy(["other@example.com", " FAMILY@example.com"]).permits(email)


@pytest.mark.parametrize(
    "email", [None, "", " ", "stranger@example.com", "family@example.com.evil.test"]
)
def test_unlisted_email_is_not_permitted(email: str | None) -> None:
    assert not AllowedEmailsPolicy(["family@example.com"]).permits(email)


@pytest.mark.parametrize("allowed_emails", [[], ["", " "]])
@pytest.mark.parametrize("email", [None, "", "family@example.com"])
def test_nobody_is_permitted_when_list_is_empty(
    allowed_emails: list[str], email: str | None
) -> None:
    assert not AllowedEmailsPolicy(allowed_emails).permits(email)


@pytest.mark.parametrize("email", [None, "stranger@example.com"])
def test_unrestricted_policy_permits_everyone(email: str | None) -> None:
    assert UnrestrictedAccessPolicy().permits(email)
