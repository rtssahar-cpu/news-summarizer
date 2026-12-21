import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test, vi } from "vitest";
import type { CalendarDate } from "../../entities/calendar_date";
import { InvalidCalendarDateError } from "../../entities/errors";
import { buildDailyBrief } from "../../use_cases/daily_brief";
import {
	ArticleApiUnavailableError,
	SessionExpiredError,
	UnexpectedArticleApiStatusError,
} from "../../use_cases/errors";
import { reloadPage } from "../hooks/reload_page";
import type { DailyBriefState } from "../hooks/use_daily_brief";
import { createI18n } from "../i18n/create_i18n";
import { BriefContent } from "./brief_content";

vi.mock("../hooks/reload_page", () => ({ reloadPage: vi.fn<() => void>() }));

const DEC_16: CalendarDate = { year: 2026, month: 12, day: 16 };

const renderContent = (state: DailyBriefState) => {
	const onReload = vi.fn<() => void>();
	render(
		<I18nextProvider i18n={createI18n()}>
			<BriefContent state={state} onReload={onReload} />
		</I18nextProvider>,
	);
	return { onReload };
};

describe("BriefContent", () => {
	test("読み込み中は、読み込み中であることを表示する", () => {
		renderContent({ status: "loading" });

		expect(screen.getByRole("status").textContent).toBe("読み込み中…");
	});

	test("読み込み済みなら、記事の一覧を表示する", () => {
		renderContent({
			status: "loaded",
			brief: buildDailyBrief(DEC_16, { articles: [], overview: null }),
		});

		expect(screen.getByText("この日の記事はありません")).toBeDefined();
	});

	test("外部が原因のエラーは、時間をおくように伝え、再読み込みのボタンで読み直す", () => {
		const { onReload } = renderContent({
			status: "error",
			error: new ArticleApiUnavailableError(503),
		});

		expect(screen.getByRole("alert").textContent).toContain(
			"時間をおいて再読み込みしてください",
		);
		fireEvent.click(screen.getByRole("button", { name: "再読み込み" }));
		expect(onReload).toHaveBeenCalledOnce();
	});

	test("ログインの期限切れは、ログインし直すボタンでページごと開き直す", () => {
		const { onReload } = renderContent({
			status: "error",
			error: new SessionExpiredError(),
		});

		expect(screen.getByRole("alert").textContent).toContain(
			"ログインの期限が切れました",
		);
		fireEvent.click(screen.getByRole("button", { name: "ログインし直す" }));
		expect(reloadPage).toHaveBeenCalledOnce();
		expect(onReload).not.toHaveBeenCalled();
	});

	test("不具合のエラーは、不具合であることを伝え、再読み込みのボタンを出さない", () => {
		renderContent({
			status: "error",
			error: new UnexpectedArticleApiStatusError(500),
		});

		expect(screen.getByRole("alert").textContent).toBe(
			"不具合のため記事を表示できません",
		);
		expect(screen.queryByRole("button")).toBeNull();
	});

	test("入力の誤りのエラーは、日付の指定が正しくないことを伝える", () => {
		renderContent({
			status: "error",
			error: new InvalidCalendarDateError("2026-02-30"),
		});

		expect(screen.getByRole("alert").textContent).toBe(
			"日付の指定が正しくありません",
		);
		expect(screen.queryByRole("button")).toBeNull();
	});
});
