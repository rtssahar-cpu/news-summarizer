import type { CalendarDate } from "../../entities/calendar_date";

/**
 * ブリーフの見出しに出す日付（日本語なら "12月16日(水)"）。形式は言語に合わせて Intl.DateTimeFormat が決める。
 * CalendarDate は時刻を持たないため、UTC の0時として作り、UTC のまま表示する（時差で日がずれないように）
 */
export const formatBriefDate = (date: CalendarDate, language: string): string =>
	new Intl.DateTimeFormat(language, {
		month: "long",
		day: "numeric",
		weekday: "short",
		timeZone: "UTC",
	}).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
