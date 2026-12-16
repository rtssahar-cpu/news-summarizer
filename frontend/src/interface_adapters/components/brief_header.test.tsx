import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test, vi } from "vitest";
import type { CalendarDate } from "../../entities/calendar_date";
import { createI18n } from "../i18n/create_i18n";
import { BriefHeader } from "./brief_header";

const DEC_15: CalendarDate = { year: 2026, month: 12, day: 15 };
const DEC_16: CalendarDate = { year: 2026, month: 12, day: 16 };

const renderHeader = (date: CalendarDate, latestDate: CalendarDate) => {
	const onNavigate = vi.fn<(date: CalendarDate) => void>();
	render(
		<I18nextProvider i18n={createI18n()}>
			<BriefHeader
				date={date}
				latestDate={latestDate}
				onNavigate={onNavigate}
			/>
		</I18nextProvider>,
	);
	return { onNavigate };
};

describe("BriefHeader", () => {
	test("日付と曜日の入った見出しを表示する", () => {
		renderHeader(DEC_16, DEC_16);

		expect(
			screen.getByRole("heading", { name: "12月16日(水) 防衛ブリーフ" }),
		).toBeDefined();
	});

	test("前日のボタンで、前日の日付を渡す", () => {
		const { onNavigate } = renderHeader(DEC_16, DEC_16);

		fireEvent.click(screen.getByRole("button", { name: "前日" }));

		expect(onNavigate).toHaveBeenCalledWith(DEC_15);
	});

	test("今日より前の日なら、翌日のボタンで翌日の日付を渡す", () => {
		const { onNavigate } = renderHeader(DEC_15, DEC_16);

		fireEvent.click(screen.getByRole("button", { name: "翌日" }));

		expect(onNavigate).toHaveBeenCalledWith(DEC_16);
	});

	test("今日を表示しているときは、翌日のボタンを押せない", () => {
		const { onNavigate } = renderHeader(DEC_16, DEC_16);
		const nextButton = screen.getByRole<HTMLButtonElement>("button", {
			name: "翌日",
		});

		fireEvent.click(nextButton);

		expect(nextButton.disabled).toBe(true);
		expect(onNavigate).not.toHaveBeenCalled();
	});
});
