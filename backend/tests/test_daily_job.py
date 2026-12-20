import logging
from unittest.mock import MagicMock, call, create_autospec

import httpx
import pytest

from app.frameworks import daily_job
from app.frameworks.daily_job import (
    EXIT_FAILURE,
    EXIT_SUCCESS,
    build_fetchers,
    decide_exit_code,
    main,
    run_daily_job,
)
from app.use_cases.create_daily_overview import TodayOverviewCreator
from app.use_cases.errors import (
    ArticleAnalysisRequestError,
    ArticleSourceUnavailableError,
    ArticleTranslationRequestError,
    DailyOverviewRequestError,
    SourceStructureChangedError,
)
from app.use_cases.process_daily_articles import (
    DailyArticleProcessor,
    SourceResult,
    count_outcomes,
)
from app.use_cases.translate_articles import TranslationResult, UntranslatedArticlesTranslator


def make_result(
    source: str,
    fetch_error: ArticleSourceUnavailableError | SourceStructureChangedError | None = None,
) -> SourceResult:
    return SourceResult(source, count_outcomes([]), fetch_error=fetch_error)


def test_build_fetchers_returns_all_target_sources_in_processing_order() -> None:
    fetchers = build_fetchers(create_autospec(httpx.Client))

    assert list(fetchers) == ["mod", "mhi", "khi", "subaru", "ihi", "melco", "nec", "hitachi"]


def test_decide_exit_code_succeeds_when_all_sources_were_processed() -> None:
    assert decide_exit_code([make_result("mod"), make_result("mhi")]) == EXIT_SUCCESS


def test_decide_exit_code_succeeds_when_source_is_temporarily_unavailable() -> None:
    results = [make_result("mod", ArticleSourceUnavailableError("mod", "503")), make_result("mhi")]

    assert decide_exit_code(results) == EXIT_SUCCESS


def test_decide_exit_code_fails_when_source_structure_changed() -> None:
    results = [make_result("mod"), make_result("mhi", SourceStructureChangedError("mhi", "変更"))]

    assert decide_exit_code(results) == EXIT_FAILURE


def make_processor(
    results: list[SourceResult] | None = None, error: Exception | None = None
) -> MagicMock:
    processor: MagicMock = create_autospec(DailyArticleProcessor, instance=True)
    processor.run.return_value = tuple(results or [])
    processor.run.side_effect = error
    return processor


def make_translator(
    result: TranslationResult | None = None, error: Exception | None = None
) -> MagicMock:
    translator: MagicMock = create_autospec(UntranslatedArticlesTranslator, instance=True)
    translator.run.return_value = result or TranslationResult(0, 0)
    translator.run.side_effect = error
    return translator


def make_overview_creator(error: Exception | None = None) -> MagicMock:
    overview_creator: MagicMock = create_autospec(TodayOverviewCreator, instance=True)
    overview_creator.run.side_effect = error
    return overview_creator


def test_run_daily_job_processes_articles_then_translates_then_creates_overview() -> None:
    calls = MagicMock()
    processor, translator = make_processor([make_result("mod")]), make_translator()
    overview_creator = make_overview_creator()
    calls.attach_mock(processor.run, "process")
    calls.attach_mock(translator.run, "translate")
    calls.attach_mock(overview_creator.run, "create_overview")

    assert run_daily_job(processor, translator, overview_creator) == EXIT_SUCCESS
    assert calls.mock_calls == [call.process(), call.translate(), call.create_overview()]


def test_run_daily_job_continues_even_when_source_failed_and_returns_failure() -> None:
    results = [make_result("mhi", SourceStructureChangedError("mhi", "変更"))]
    translator, overview_creator = make_translator(), make_overview_creator()

    assert run_daily_job(make_processor(results), translator, overview_creator) == EXIT_FAILURE
    translator.run.assert_called_once_with()
    overview_creator.run.assert_called_once_with()


def test_run_daily_job_creates_overview_when_some_articles_could_not_be_translated() -> None:
    processor = make_processor([make_result("mod")])
    translator = make_translator(TranslationResult(translated_count=1, failed_count=2))
    overview_creator = make_overview_creator()

    assert run_daily_job(processor, translator, overview_creator) == EXIT_SUCCESS
    overview_creator.run.assert_called_once_with()


def test_run_daily_job_logs_error_and_fails_when_processing_is_aborted(
    caplog: pytest.LogCaptureFixture,
) -> None:
    processor = make_processor(error=ArticleAnalysisRequestError("認証エラー"))
    translator, overview_creator = make_translator(), make_overview_creator()

    assert run_daily_job(processor, translator, overview_creator) == EXIT_FAILURE
    assert any(record.levelno == logging.ERROR for record in caplog.records)
    translator.run.assert_not_called()
    overview_creator.run.assert_not_called()


def test_run_daily_job_logs_error_and_fails_when_translation_is_aborted(
    caplog: pytest.LogCaptureFixture,
) -> None:
    processor = make_processor([make_result("mod")])
    translator = make_translator(error=ArticleTranslationRequestError("認証エラー"))
    overview_creator = make_overview_creator()

    assert run_daily_job(processor, translator, overview_creator) == EXIT_FAILURE
    assert any(record.levelno == logging.ERROR for record in caplog.records)
    overview_creator.run.assert_not_called()


def test_run_daily_job_logs_error_and_fails_when_overview_creation_is_aborted(
    caplog: pytest.LogCaptureFixture,
) -> None:
    processor = make_processor([make_result("mod")])
    overview_creator = make_overview_creator(error=DailyOverviewRequestError("認証エラー"))

    assert run_daily_job(processor, make_translator(), overview_creator) == EXIT_FAILURE
    assert any(record.levelno == logging.ERROR for record in caplog.records)


def test_main_fails_without_calling_processor_when_api_key_is_unset(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    fake_run_daily_job = MagicMock()
    monkeypatch.setattr(daily_job, "run_daily_job", fake_run_daily_job)

    assert main() == EXIT_FAILURE
    fake_run_daily_job.assert_not_called()


def test_main_runs_daily_job_with_assembled_processor_and_returns_its_exit_code(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(daily_job, "SessionLocal", MagicMock())
    fake_run_daily_job = MagicMock(return_value=EXIT_SUCCESS)
    monkeypatch.setattr(daily_job, "run_daily_job", fake_run_daily_job)

    assert main() == EXIT_SUCCESS
    processor, translator, overview_creator = fake_run_daily_job.call_args.args
    assert isinstance(processor, DailyArticleProcessor)
    assert isinstance(translator, UntranslatedArticlesTranslator)
    assert isinstance(overview_creator, TodayOverviewCreator)
