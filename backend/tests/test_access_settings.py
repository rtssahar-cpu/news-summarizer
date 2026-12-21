import pytest

from app.frameworks.access_settings import build_access_policy


def test_comma_separated_emails_are_permitted() -> None:
    policy = build_access_policy("father@example.com, mother@example.com,", None)

    assert policy.permits("father@example.com")
    assert policy.permits("mother@example.com")
    assert not policy.permits("stranger@example.com")
    assert not policy.permits("")


@pytest.mark.parametrize("allowed_emails", [None, ""])
@pytest.mark.parametrize("access_control", [None, "", "enabled", "Disabled", "true"])
def test_nobody_is_permitted_unless_explicitly_disabled(
    allowed_emails: str | None, access_control: str | None
) -> None:
    assert not build_access_policy(allowed_emails, access_control).permits("family@example.com")


@pytest.mark.parametrize("allowed_emails", [None, ""])
def test_everyone_is_permitted_when_disabled_without_list(allowed_emails: str | None) -> None:
    assert build_access_policy(allowed_emails, "disabled").permits(None)


def test_list_takes_precedence_over_disabled() -> None:
    policy = build_access_policy("family@example.com", "disabled")

    assert policy.permits("family@example.com")
    assert not policy.permits("stranger@example.com")
