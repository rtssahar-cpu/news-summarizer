import { useCallback, useEffect, useState } from "react";
import { InvalidInputError } from "../../entities/application_error";
import { resolveBriefDate } from "../../entities/brief_date";
import {
	type CalendarDate,
	formatCalendarDate,
} from "../../entities/calendar_date";

/** URL から決めた表示する日付。不正な日付（実在しない・今日より先）は invalid として画面に出し分けさせる */
export type BriefDateResolution =
	| { readonly status: "valid"; readonly date: CalendarDate }
	| { readonly status: "invalid"; readonly error: InvalidInputError };

export type UseBriefDateFromUrlResult = {
	readonly resolution: BriefDateResolution;
	/** 日付を移動する（URL の ?date= を書き換え、ブラウザの履歴に積む） */
	readonly navigate: (date: CalendarDate) => void;
};

const DATE_QUERY_KEY = "date";

const resolveFromSearch = (
	search: string,
	today: CalendarDate,
): BriefDateResolution => {
	const dateText = new URLSearchParams(search).get(DATE_QUERY_KEY);
	try {
		return { status: "valid", date: resolveBriefDate(dateText, today) };
	} catch (error: unknown) {
		if (error instanceof InvalidInputError) {
			return { status: "invalid", error };
		}
		throw error;
	}
};

/**
 * 表示するブリーフの日付を URL の ?date=YYYY-MM-DD で持つ（日付なしは今日）。
 * 戻る・進む（popstate）にも追従する。today は日本時間の今日（今日より先の日付を不正にするため）
 */
export const useBriefDateFromUrl = (
	today: CalendarDate,
): UseBriefDateFromUrlResult => {
	const [search, setSearch] = useState(() => window.location.search);

	useEffect(() => {
		const syncWithLocation = () => setSearch(window.location.search);
		window.addEventListener("popstate", syncWithLocation);
		return () => window.removeEventListener("popstate", syncWithLocation);
	}, []);

	const navigate = useCallback((date: CalendarDate) => {
		// ?date= 以外のパラメーターは残す
		const query = new URLSearchParams(window.location.search);
		query.set(DATE_QUERY_KEY, formatCalendarDate(date));
		const nextSearch = `?${query}`;
		window.history.pushState(null, "", nextSearch);
		setSearch(nextSearch);
	}, []);

	return { resolution: resolveFromSearch(search, today), navigate };
};
