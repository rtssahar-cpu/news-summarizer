import { InvalidCalendarDateError } from "./errors";

/**
 * 時刻を持たない日付（日本時間の暦の日付。ブリーフの「何日の分か」を表す）。月は 1〜12。
 * `Date` は時差の影響を受けるため、計算は UTC で行い、常に新しい値を返す
 */
export type CalendarDate = {
	readonly year: number;
	readonly month: number;
	readonly day: number;
};

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const toUtcDate = (date: CalendarDate): Date =>
	new Date(Date.UTC(date.year, date.month - 1, date.day));

const fromUtcDate = (utcDate: Date): CalendarDate => ({
	year: utcDate.getUTCFullYear(),
	month: utcDate.getUTCMonth() + 1,
	day: utcDate.getUTCDate(),
});

const shiftDays = (date: CalendarDate, days: number): CalendarDate =>
	fromUtcDate(new Date(Date.UTC(date.year, date.month - 1, date.day + days)));

/** "YYYY-MM-DD" を日付にする。形式が違う・実在しない日付（2月30日など）は InvalidCalendarDateError */
export const parseCalendarDate = (text: string): CalendarDate => {
	const match = ISO_DATE_PATTERN.exec(text);
	if (match === null) {
		throw new InvalidCalendarDateError(text);
	}
	const [, year, month, day] = match;
	const parsed = { year: Number(year), month: Number(month), day: Number(day) };
	// Date.UTC は 2月30日を 3月2日に繰り上げるため、往復して変わらないことで実在を確かめる
	if (!isSameCalendarDate(fromUtcDate(toUtcDate(parsed)), parsed)) {
		throw new InvalidCalendarDateError(text);
	}
	return parsed;
};

/** API の `date` パラメーターに渡す "YYYY-MM-DD" の形式にする */
export const formatCalendarDate = (date: CalendarDate): string =>
	[
		String(date.year).padStart(4, "0"),
		String(date.month).padStart(2, "0"),
		String(date.day).padStart(2, "0"),
	].join("-");

export const previousDay = (date: CalendarDate): CalendarDate =>
	shiftDays(date, -1);

export const nextDay = (date: CalendarDate): CalendarDate => shiftDays(date, 1);

export const isSameCalendarDate = (a: CalendarDate, b: CalendarDate): boolean =>
	a.year === b.year && a.month === b.month && a.day === b.day;

// 日本時間は UTC+9 で、夏時間がないため固定のずれで計算できる
const JAPAN_UTC_OFFSET_MILLISECONDS = 9 * 60 * 60 * 1000;

/**
 * ある時点の、日本時間での暦の日付（ブリーフの「今日」を決めるのに使う）。
 * 現在時刻は外側から渡す（entities では時計を読まず、テストで時刻を固定できるようにする）
 */
export const calendarDateInJapan = (instant: Date): CalendarDate =>
	fromUtcDate(new Date(instant.getTime() + JAPAN_UTC_OFFSET_MILLISECONDS));

/** a が b より前の日か（今日より先へ進めないようにする判定に使う） */
export const isBeforeCalendarDate = (
	a: CalendarDate,
	b: CalendarDate,
): boolean => toUtcDate(a).getTime() < toUtcDate(b).getTime();
