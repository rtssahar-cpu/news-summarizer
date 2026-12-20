from app.interface_adapters.gateways.article_translation_output import (
    ArticleTranslationOutput,
    TranslatedTextOutput,
)
from app.interface_adapters.gateways.article_translation_prompt import (
    TRANSLATION_SYSTEM_PROMPT,
    build_translation_user_message,
)
from app.use_cases.article_translation_repository import UntranslatedArticle


def test_system_prompt_mentions_output_field_names() -> None:
    field_names = {*ArticleTranslationOutput.model_fields, *TranslatedTextOutput.model_fields}

    assert all(field_name in TRANSLATION_SYSTEM_PROMPT for field_name in field_names)


def test_user_message_wraps_title_and_summary_in_tags() -> None:
    article = UntranslatedArticle(
        article_id=1, title="契約を締結", summary_text="概要: 契約を締結した。\n金額・数量: 10億円"
    )

    message = build_translation_user_message(article)

    assert "<title>契約を締結</title>" in message
    assert "<summary_text>\n概要: 契約を締結した。\n金額・数量: 10億円\n</summary_text>" in message
