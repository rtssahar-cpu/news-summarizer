import { act, renderHook } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { CalendarDate } from "../../entities/calendar_date";
import {
	buildDailyBrief,
	type DailyBrief,
	type LoadDailyBrief,
} from "../../use_cases/daily_brief";
import { ArticleApiUnavailableError } from "../../use_cases/errors";
import { useDailyBrief } from "./use_daily_brief";

const NOV_30: CalendarDate = { year: 2026, month: 11, day: 30 };
const DEC_1: CalendarDate = { year: 2026, month: 12, day: 1 };

type PendingLoad = {
	readonly date: CalendarDate;
	readonly resolve: (brief: DailyBrief) => void;
	readonly reject: (error: unknown) => void;
};

/** 呼ばれるたびに終わっていない Promise を返し、応答の届く順番をテストから決められる偽の読み込み */
const createControllableLoader = () => {
	const pendingLoads: PendingLoad[] = [];
	const load = vi.fn<LoadDailyBrief>(
		(date) =>
			new Promise((resolve, reject) => {
				pendingLoads.push({ date, resolve, reject });
			}),
	);
	const settle = async (index: number, finish: (load: PendingLoad) => void) => {
		const pendingLoad = pendingLoads[index];
		if (pendingLoad === undefined) {
			throw new Error(`${index}番目の読み込みは呼ばれていません`);
		}
		await act(async () => finish(pendingLoad));
	};
	return { load, pendingLoads, settle };
};

/** 受け止めたエラーを onCatch で知らせるだけの Error Boundary */
class TestErrorBoundary extends Component<
	{ readonly children: ReactNode; readonly onCatch: (error: unknown) => void },
	{ readonly hasError: boolean }
> {
	override state = { hasError: false };
	static getDerivedStateFromError() {
		return { hasError: true };
	}
	override componentDidCatch(error: unknown) {
		this.props.onCatch(error);
	}
	override render() {
		return this.state.hasError ? null : this.props.children;
	}
}

const emptyBrief = (date: CalendarDate): DailyBrief =>
	buildDailyBrief(date, { articles: [], overview: null });

describe("useDailyBrief", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("最初は読み込み中で、指定した日を読み込む", () => {
		const { load } = createControllableLoader();
		const { result } = renderHook(() => useDailyBrief(load, NOV_30));
		expect(result.current.state).toEqual({ status: "loading" });
		expect(load).toHaveBeenCalledExactlyOnceWith(NOV_30);
	});

	test("読み込めたら loaded になる（0件も loaded）", async () => {
		const { load, settle } = createControllableLoader();
		const { result } = renderHook(() => useDailyBrief(load, NOV_30));
		await settle(0, ({ resolve }) => resolve(emptyBrief(NOV_30)));
		expect(result.current.state).toEqual({
			status: "loaded",
			brief: emptyBrief(NOV_30),
		});
	});

	test("ApplicationError は error の状態になる", async () => {
		const { load, settle } = createControllableLoader();
		const { result } = renderHook(() => useDailyBrief(load, NOV_30));
		const error = new ArticleApiUnavailableError(503);
		await settle(0, ({ reject }) => reject(error));
		expect(result.current.state).toEqual({ status: "error", error });
	});

	test("ApplicationError 以外のエラーは Error Boundary に投げる", async () => {
		// React が Error Boundary で受け止めたエラーを console.error に出すため、テストの出力から外す
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const caughtErrors: unknown[] = [];
		const { load, settle } = createControllableLoader();
		renderHook(() => useDailyBrief(load, NOV_30), {
			wrapper: ({ children }) => (
				<TestErrorBoundary onCatch={(error) => caughtErrors.push(error)}>
					{children}
				</TestErrorBoundary>
			),
		});
		const unexpectedError = new TypeError("想定外");
		await settle(0, ({ reject }) => reject(unexpectedError));
		expect(caughtErrors).toEqual([unexpectedError]);
	});

	test("日付を変えると読み込み中に戻り、遅れて届いた前の日付の応答は捨てる", async () => {
		const { load, pendingLoads, settle } = createControllableLoader();
		const { result, rerender } = renderHook(
			({ date }) => useDailyBrief(load, date),
			{ initialProps: { date: NOV_30 } },
		);
		rerender({ date: DEC_1 });
		expect(result.current.state).toEqual({ status: "loading" });
		expect(pendingLoads.map((pending) => pending.date)).toEqual([
			NOV_30,
			DEC_1,
		]);
		await settle(1, ({ resolve }) => resolve(emptyBrief(DEC_1)));
		await settle(0, ({ resolve }) => resolve(emptyBrief(NOV_30)));
		expect(result.current.state).toEqual({
			status: "loaded",
			brief: emptyBrief(DEC_1),
		});
	});

	test("同じ日付のオブジェクトを作り直しても読み込み直さない", () => {
		const { load } = createControllableLoader();
		const { rerender } = renderHook(({ date }) => useDailyBrief(load, date), {
			initialProps: { date: NOV_30 },
		});
		rerender({ date: { ...NOV_30 } });
		expect(load).toHaveBeenCalledOnce();
	});

	test("reload でエラーから読み込み中に戻り、読み直した結果を返す", async () => {
		const { load, settle } = createControllableLoader();
		const { result } = renderHook(() => useDailyBrief(load, NOV_30));
		await settle(0, ({ reject }) =>
			reject(new ArticleApiUnavailableError(503)),
		);
		act(() => result.current.reload());
		expect(result.current.state).toEqual({ status: "loading" });
		expect(load).toHaveBeenNthCalledWith(2, NOV_30);
		await settle(1, ({ resolve }) => resolve(emptyBrief(NOV_30)));
		expect(result.current.state).toEqual({
			status: "loaded",
			brief: emptyBrief(NOV_30),
		});
	});
});
