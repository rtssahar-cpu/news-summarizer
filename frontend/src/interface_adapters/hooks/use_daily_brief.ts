import { useCallback, useEffect, useState } from "react";
import { ApplicationError } from "../../entities/application_error";
import {
	type CalendarDate,
	formatCalendarDate,
	parseCalendarDate,
} from "../../entities/calendar_date";
import type { DailyBrief, LoadDailyBrief } from "../../use_cases/daily_brief";

/** 画面に渡すブリーフの状態。0件は loaded のまま（記事の配列が空かどうかで画面が出し分ける） */
export type DailyBriefState =
	| { readonly status: "loading" }
	| { readonly status: "error"; readonly error: ApplicationError }
	| { readonly status: "loaded"; readonly brief: DailyBrief };

export type UseDailyBriefResult = {
	readonly state: DailyBriefState;
	/** 表示中の日付のブリーフを読み直す（エラーのときの「再読み込み」ボタン用） */
	readonly reload: () => void;
};

/** 読み込みの結果。ApplicationError 以外（不具合）は unexpected として持ち、描画中に投げ直す */
type LoadOutcome =
	| Exclude<DailyBriefState, { status: "loading" }>
	| { readonly status: "unexpected"; readonly error: unknown };

/** どの読み込み（日付と読み直しの回数）の結果かを付けて持つ。今の読み込みと合わない結果は使わない */
type SettledLoad = {
	readonly requestKey: string;
	readonly outcome: LoadOutcome;
};

const LOADING_STATE: DailyBriefState = { status: "loading" };

const toRequestKey = (dateKey: string, reloadCount: number): string =>
	`${dateKey}#${reloadCount}`;

const toFailureOutcome = (error: unknown): LoadOutcome =>
	error instanceof ApplicationError
		? { status: "error", error }
		: { status: "unexpected", error };

/**
 * 指定した日のブリーフを読み込む。loadDailyBrief は main.tsx で作った同じ関数を渡し続けること
 * （描画のたびに作り直すと、そのたびに読み込み直す）。
 * 日付を変えたあとに届いた前の日付の応答は捨てる。ApplicationError 以外のエラーは Error Boundary に任せる
 */
export const useDailyBrief = (
	loadDailyBrief: LoadDailyBrief,
	date: CalendarDate,
): UseDailyBriefResult => {
	const dateKey = formatCalendarDate(date);
	const [reloadCount, setReloadCount] = useState(0);
	const [settledLoad, setSettledLoad] = useState<SettledLoad | null>(null);

	useEffect(() => {
		const requestKey = toRequestKey(dateKey, reloadCount);
		const abortController = new AbortController();
		const settle = (outcome: LoadOutcome) => {
			if (!abortController.signal.aborted) {
				setSettledLoad({ requestKey, outcome });
			}
		};
		void loadDailyBrief(parseCalendarDate(dateKey)).then(
			(brief) => settle({ status: "loaded", brief }),
			(error: unknown) => settle(toFailureOutcome(error)),
		);
		return () => abortController.abort();
	}, [loadDailyBrief, dateKey, reloadCount]);

	const reload = useCallback(() => setReloadCount((count) => count + 1), []);

	const isCurrentLoad =
		settledLoad?.requestKey === toRequestKey(dateKey, reloadCount);
	if (!isCurrentLoad) {
		return { state: LOADING_STATE, reload };
	}
	// 描画中に投げたエラーは、React が外側のいちばん近い Error Boundary に渡す
	// （main.tsx でアプリ全体を囲む Error Boundary。ロードマップ7）
	if (settledLoad.outcome.status === "unexpected") {
		throw settledLoad.outcome.error;
	}
	return { state: settledLoad.outcome, reload };
};
