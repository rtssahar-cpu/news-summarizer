import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, test, vi } from "vitest";
import { parseCalendarDate } from "../../entities/calendar_date";
import {
	buildDailyBrief,
	type LoadDailyBrief,
} from "../../use_cases/daily_brief";
import { createI18n } from "../i18n/create_i18n";
import { BriefPage } from "./brief_page";

const TODAY = parseCalendarDate("2026-12-16");

/** URL を決めてから描画する。読み込みはどの日付でも0件のブリーフを返す */
const renderPage = (url: string) => {
	window.history.replaceState(null, "", url);
	const loadDailyBrief = vi.fn<LoadDailyBrief>((date) =>
		Promise.resolve(buildDailyBrief(date, [])),
	);
	render(
		<I18nextProvider i18n={createI18n()}>
			<BriefPage loadDailyBrief={loadDailyBrief} today={TODAY} />
		</I18nextProvider>,
	);
	return { loadDailyBrief };
};

afterEach(() => {
	window.history.replaceState(null, "", "/");
});

describe("BriefPage", () => {
	test("日付の指定がなければ、今日のブリーフを読み込んで表示する", async () => {
		const { loadDailyBrief } = renderPage("/");

		expect(screen.getByRole("heading").textContent).toBe(
			"12月16日(水) 防衛ブリーフ",
		);
		expect(await screen.findByText("この日の記事はありません")).toBeDefined();
		expect(loadDailyBrief).toHaveBeenCalledWith(TODAY);
	});

	test("前日のボタンで URL を書き換え、前日のブリーフを読み込む", async () => {
		const { loadDailyBrief } = renderPage("/?date=2026-12-16");

		fireEvent.click(screen.getByRole("button", { name: "前日" }));

		expect(window.location.search).toBe("?date=2026-12-15");
		expect(screen.getByRole("heading").textContent).toBe(
			"12月15日(火) 防衛ブリーフ",
		);
		expect(await screen.findByText("この日の記事はありません")).toBeDefined();
		expect(loadDailyBrief).toHaveBeenLastCalledWith(
			parseCalendarDate("2026-12-15"),
		);
	});

	test.each(["/?date=2026-02-30", "/?date=2026-12-17"])(
		"%s は不正な日付として伝え、読み込まない",
		(url) => {
			const { loadDailyBrief } = renderPage(url);

			expect(screen.getByRole("alert").textContent).toContain(
				"日付の指定が正しくありません",
			);
			expect(screen.queryByRole("heading")).toBeNull();
			expect(loadDailyBrief).not.toHaveBeenCalled();
		},
	);

	test("不正な日付のときは、今日のブリーフへのリンクで今日へ移動する", async () => {
		renderPage("/?date=2026-02-30");

		fireEvent.click(screen.getByRole("link", { name: "今日のブリーフへ" }));

		expect(window.location.search).toBe("?date=2026-12-16");
		expect(screen.getByRole("heading").textContent).toBe(
			"12月16日(水) 防衛ブリーフ",
		);
		expect(await screen.findByText("この日の記事はありません")).toBeDefined();
	});
});
