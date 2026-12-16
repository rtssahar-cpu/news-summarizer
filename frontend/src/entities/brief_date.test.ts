import { describe, expect, test } from "vitest";
import { resolveBriefDate } from "./brief_date";
import { parseCalendarDate } from "./calendar_date";
import { FutureBriefDateError, InvalidCalendarDateError } from "./errors";

const today = parseCalendarDate("2026-12-16");

describe("resolveBriefDate", () => {
	test("日付の指定がなければ今日", () => {
		expect(resolveBriefDate(null, today)).toEqual(today);
	});

	test.each([
		"2026-12-16", // 今日
		"2026-12-15",
		"2025-01-01",
	])("今日以前の %s はその日付", (text) => {
		expect(resolveBriefDate(text, today)).toEqual(parseCalendarDate(text));
	});

	test.each(["2026-12-17", "2027-01-01"])(
		"今日より先の %s はエラー",
		(text) => {
			expect(() => resolveBriefDate(text, today)).toThrow(FutureBriefDateError);
		},
	);

	test.each(["", "2026-02-30", "20261216"])(
		"形式が違う・実在しない %j はエラー",
		(text) => {
			expect(() => resolveBriefDate(text, today)).toThrow(
				InvalidCalendarDateError,
			);
		},
	);
});
