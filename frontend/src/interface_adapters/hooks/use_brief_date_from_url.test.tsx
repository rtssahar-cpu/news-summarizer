import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { parseCalendarDate } from "../../entities/calendar_date";
import {
	FutureBriefDateError,
	InvalidCalendarDateError,
} from "../../entities/errors";
import { useBriefDateFromUrl } from "./use_brief_date_from_url";

const TODAY = parseCalendarDate("2026-12-16");

const renderWithUrl = (url: string) => {
	window.history.replaceState(null, "", url);
	return renderHook(() => useBriefDateFromUrl(TODAY));
};

afterEach(() => {
	window.history.replaceState(null, "", "/");
});

describe("useBriefDateFromUrl", () => {
	test("?date= がなければ今日", () => {
		const { result } = renderWithUrl("/");
		expect(result.current.resolution).toEqual({ status: "valid", date: TODAY });
	});

	test("?date= の日付を表示する日付にする", () => {
		const { result } = renderWithUrl("/?date=2026-12-10");
		expect(result.current.resolution).toEqual({
			status: "valid",
			date: parseCalendarDate("2026-12-10"),
		});
	});

	test.each([
		["/?date=2026-02-30", InvalidCalendarDateError],
		["/?date=", InvalidCalendarDateError],
		["/?date=2026-12-17", FutureBriefDateError],
	])("%s は不正な日付", (url, errorClass) => {
		const { result } = renderWithUrl(url);
		const { resolution } = result.current;
		expect(resolution.status).toBe("invalid");
		expect(resolution.status === "invalid" && resolution.error).toBeInstanceOf(
			errorClass,
		);
	});

	test("navigate で URL を書き換え、ほかのパラメーターは残す", () => {
		const { result } = renderWithUrl("/?date=2026-12-10&lang=ja");
		act(() => result.current.navigate(parseCalendarDate("2026-12-09")));
		expect(window.location.search).toBe("?date=2026-12-09&lang=ja");
		expect(result.current.resolution).toEqual({
			status: "valid",
			date: parseCalendarDate("2026-12-09"),
		});
	});

	test("戻る（popstate）で URL の日付に追従する", () => {
		const { result } = renderWithUrl("/?date=2026-12-10");
		act(() => {
			window.history.replaceState(null, "", "/?date=2026-12-01");
			window.dispatchEvent(new PopStateEvent("popstate"));
		});
		expect(result.current.resolution).toEqual({
			status: "valid",
			date: parseCalendarDate("2026-12-01"),
		});
	});
});
