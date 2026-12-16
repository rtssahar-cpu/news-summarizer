import { describe, expect, test } from "vitest";
import {
	calendarDateInJapan,
	formatCalendarDate,
	isBeforeCalendarDate,
	isSameCalendarDate,
	nextDay,
	parseCalendarDate,
	previousDay,
} from "./calendar_date";
import { InvalidCalendarDateError } from "./errors";

describe("parseCalendarDate", () => {
	test.each([
		["2026-11-30", { year: 2026, month: 11, day: 30 }],
		["2026-01-05", { year: 2026, month: 1, day: 5 }],
		["2028-02-29", { year: 2028, month: 2, day: 29 }], // うるう年
	])("%s を日付にする", (text, expected) => {
		expect(parseCalendarDate(text)).toEqual(expected);
	});

	test.each([
		"",
		"2026/11/30",
		"2026-1-5",
		"2026-11-30T00:00:00Z",
		" 2026-11-30",
	])("形式が違う %j はエラー", (text) => {
		expect(() => parseCalendarDate(text)).toThrow(InvalidCalendarDateError);
	});

	test.each([
		"2026-02-29", // うるう年でない
		"2026-02-30",
		"2026-04-31",
		"2026-13-01",
		"2026-00-10",
		"2026-11-00",
		"0050-01-01", // Date.UTC が 1950年として扱う
	])("実在しない %s はエラー", (text) => {
		expect(() => parseCalendarDate(text)).toThrow(InvalidCalendarDateError);
	});
});

describe("formatCalendarDate", () => {
	test("月・日を2桁にそろえる", () => {
		expect(formatCalendarDate({ year: 2026, month: 1, day: 5 })).toBe(
			"2026-01-05",
		);
	});

	test("parseCalendarDate と往復して同じ文字列に戻る", () => {
		expect(formatCalendarDate(parseCalendarDate("2026-11-30"))).toBe(
			"2026-11-30",
		);
	});
});

describe("previousDay / nextDay", () => {
	test.each([
		["2026-11-29", "2026-11-30"],
		["2026-11-30", "2026-12-01"], // 月末
		["2026-12-31", "2027-01-01"], // 年末
		["2026-02-28", "2026-03-01"], // うるう年でない2月
		["2028-02-28", "2028-02-29"], // うるう年の2月
		["2028-02-29", "2028-03-01"],
	])("%s の翌日は %s、%s の前日は %s", (before, after) => {
		expect(nextDay(parseCalendarDate(before))).toEqual(
			parseCalendarDate(after),
		);
		expect(previousDay(parseCalendarDate(after))).toEqual(
			parseCalendarDate(before),
		);
	});

	test("元の日付は変えずに新しい値を返す", () => {
		const original = Object.freeze(parseCalendarDate("2026-11-30"));
		const next = nextDay(original);
		expect(next).not.toBe(original);
		expect(original).toEqual({ year: 2026, month: 11, day: 30 });
	});
});

describe("isSameCalendarDate / isBeforeCalendarDate", () => {
	const today = parseCalendarDate("2026-11-30");

	test("同じ日", () => {
		expect(isSameCalendarDate(today, parseCalendarDate("2026-11-30"))).toBe(
			true,
		);
		expect(isBeforeCalendarDate(today, parseCalendarDate("2026-11-30"))).toBe(
			false,
		);
	});

	test.each([
		["2026-11-29", true],
		["2025-12-31", true], // 年をまたぐ
		["2026-12-01", false],
		["2027-01-01", false],
	])("%s は 2026-11-30 より前か: %s", (text, expected) => {
		expect(isBeforeCalendarDate(parseCalendarDate(text), today)).toBe(expected);
	});
});

describe("calendarDateInJapan", () => {
	test.each([
		["2026-12-15T14:59:59Z", "2026-12-15"], // 日本時間 23:59:59
		["2026-12-15T15:00:00Z", "2026-12-16"], // 日本時間 0:00 で日付が変わる
		["2026-12-31T15:00:00Z", "2027-01-01"], // 年をまたぐ
		["2028-02-28T15:00:00Z", "2028-02-29"], // うるう年
	])("%s は日本時間で %s", (instant, expected) => {
		expect(calendarDateInJapan(new Date(instant))).toEqual(
			parseCalendarDate(expected),
		);
	});
});
