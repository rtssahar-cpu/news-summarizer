import {
	type CalendarDate,
	isBeforeCalendarDate,
	parseCalendarDate,
} from "./calendar_date";
import { FutureBriefDateError } from "./errors";

/**
 * 表示するブリーフの日付を決める。日付の指定がなければ今日にする。
 * 形式が違う・実在しない日付は InvalidCalendarDateError、今日より先は FutureBriefDateError（どちらも InvalidInputError）
 */
export const resolveBriefDate = (
	dateText: string | null,
	today: CalendarDate,
): CalendarDate => {
	if (dateText === null) {
		return today;
	}
	const date = parseCalendarDate(dateText);
	if (isBeforeCalendarDate(today, date)) {
		throw new FutureBriefDateError(dateText);
	}
	return date;
};
