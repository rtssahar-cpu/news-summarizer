import { act, renderHook } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { CalendarDate } from "../../entities/calendar_date";
import type { AskBriefQuestion } from "../../use_cases/ask_brief_question";
import {
	BriefChatUnavailableError,
	InvalidBriefQuestionError,
} from "../../use_cases/errors";
import { UnexpectedErrorGuard } from "../components/unexpected_error_guard";
import { createI18n } from "../i18n/create_i18n";
import type { ChatQuestion } from "./brief_chat_state";
import { useBriefChat } from "./use_brief_chat";

const NOV_30: CalendarDate = { year: 2026, month: 11, day: 30 };
const DEC_1: CalendarDate = { year: 2026, month: 12, day: 1 };
const QUESTION: ChatQuestion = {
	question: "要点は？",
	model: "sonnet",
	effort: "low",
	language: "ja",
};
const NEXT_QUESTION: ChatQuestion = {
	question: "詳しく",
	model: "opus",
	effort: "high",
	language: "en",
};

type AnswerController = ReadableStreamDefaultController<string>;

/** 呼ばれるたびに終わっていない回答を返し、文字の届く時点をテストから決められる偽の処理 */
const createControllableAsk = () => {
	const controllers: AnswerController[] = [];
	const askBriefQuestion = vi.fn<AskBriefQuestion>(
		() =>
			new ReadableStream<string>({
				start: (controller) => {
					controllers.push(controller);
				},
			}),
	);
	const control = async (
		index: number,
		operate: (controller: AnswerController) => void,
	) => {
		const controller = controllers[index];
		if (controller === undefined) {
			throw new Error(`${index}番目の質問は送られていません`);
		}
		await act(async () => {
			operate(controller);
			// ストリームの読み取りが状態に届くまで待つ
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
	};
	return { askBriefQuestion, control };
};

const renderBriefChat = (askBriefQuestion: AskBriefQuestion) =>
	renderHook(() => useBriefChat(askBriefQuestion, NOV_30));

describe("useBriefChat", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("最初は会話が空で、質問を送らない", () => {
		const { askBriefQuestion } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		expect(result.current.turns).toEqual([]);
		expect(askBriefQuestion).not.toHaveBeenCalled();
	});

	test("質問すると回答中になり、届いた文字を順に足して完了する", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		act(() => result.current.ask(QUESTION));
		expect(askBriefQuestion).toHaveBeenCalledExactlyOnceWith(
			{ ...QUESTION, date: NOV_30, history: [] },
			expect.any(AbortSignal),
		);
		await control(0, (answer) => answer.enqueue("要点は"));
		expect(result.current.turns).toEqual([
			{ ...QUESTION, answer: "要点は", progress: { status: "answering" } },
		]);
		await control(0, (answer) => {
			answer.enqueue("2つ");
			answer.close();
		});
		expect(result.current.turns).toEqual([
			{ ...QUESTION, answer: "要点は2つ", progress: { status: "completed" } },
		]);
	});

	test("次の質問では、前のやり取りを履歴として送る", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		act(() => result.current.ask(QUESTION));
		await control(0, (answer) => {
			answer.enqueue("回答");
			answer.close();
		});
		act(() => result.current.ask(NEXT_QUESTION));
		expect(askBriefQuestion).toHaveBeenLastCalledWith(
			{
				...NEXT_QUESTION,
				date: NOV_30,
				history: [{ question: "要点は？", answer: "回答" }],
			},
			expect.any(AbortSignal),
		);
	});

	test("回答中は、次の質問を送らない（描画の前に続けて呼ばれても）", () => {
		const { askBriefQuestion } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		act(() => {
			result.current.ask(QUESTION);
			result.current.ask(NEXT_QUESTION);
		});
		act(() => result.current.ask(NEXT_QUESTION));
		expect(askBriefQuestion).toHaveBeenCalledOnce();
		expect(result.current.turns).toHaveLength(1);
	});

	test("途中で失敗したら届いた分を残して失敗になり、次の質問を送れる", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		const error = new BriefChatUnavailableError("HTTP 503");
		act(() => result.current.ask(QUESTION));
		await control(0, (answer) => answer.enqueue("途中"));
		await control(0, (answer) => answer.error(error));
		expect(result.current.turns).toEqual([
			{ ...QUESTION, answer: "途中", progress: { status: "failed", error } },
		]);
		act(() => result.current.ask(NEXT_QUESTION));
		expect(askBriefQuestion).toHaveBeenCalledTimes(2);
	});

	test("送る前に質問の誤りで投げられたエラーも、失敗として扱う", async () => {
		const error = new InvalidBriefQuestionError("質問が空です");
		const { result } = renderBriefChat(() => {
			throw error;
		});
		await act(async () => result.current.ask({ ...QUESTION, question: "" }));
		expect(result.current.turns.at(-1)?.progress).toEqual({
			status: "failed",
			error,
		});
	});

	test("ApplicationError 以外のエラーは Error Boundary に投げる", async () => {
		// React が Error Boundary で受け止めたエラーを console.error に出すため、テストの出力から外す
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const i18n = createI18n();
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderHook(
			() => useBriefChat(askBriefQuestion, NOV_30),
			{
				wrapper: ({ children }) => (
					<I18nextProvider i18n={i18n}>
						<UnexpectedErrorGuard>{children}</UnexpectedErrorGuard>
					</I18nextProvider>
				),
			},
		);
		act(() => result.current.ask(QUESTION));
		await control(0, (answer) => answer.error(new TypeError("想定外")));
		expect(document.body.textContent).toContain(
			i18n.t("status.unexpectedError"),
		);
	});

	test("画面を閉じたら、回答の受信を中断する", () => {
		const { askBriefQuestion } = createControllableAsk();
		const { result, unmount } = renderBriefChat(askBriefQuestion);
		act(() => result.current.ask(QUESTION));
		const signal = askBriefQuestion.mock.calls[0]?.[1];
		expect(signal?.aborted).toBe(false);
		unmount();
		expect(signal?.aborted).toBe(true);
	});

	test("停止すると受信を中断し、届いた分を残す。遅れて届いた文字は足さない", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		act(() => result.current.ask(QUESTION));
		await control(0, (answer) => answer.enqueue("途中"));
		act(() => result.current.stop());
		expect(askBriefQuestion.mock.calls[0]?.[1].aborted).toBe(true);
		await control(0, (answer) => answer.enqueue("遅れ"));
		expect(result.current.turns).toEqual([
			{ ...QUESTION, answer: "途中", progress: { status: "stopped" } },
		]);
	});

	test("停止してすぐ次の質問を送っても、前の受信の終わりに影響されない", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		act(() => result.current.ask(QUESTION));
		act(() => result.current.stop());
		act(() => result.current.ask(NEXT_QUESTION));
		expect(askBriefQuestion.mock.lastCall?.[0].history).toEqual([]);
		await control(0, (answer) => answer.close());
		// 次の質問は回答中のままなので、さらに送ることはできず、止めることはできる
		act(() => result.current.ask(QUESTION));
		expect(askBriefQuestion).toHaveBeenCalledTimes(2);
		act(() => result.current.stop());
		expect(askBriefQuestion.mock.lastCall?.[1].aborted).toBe(true);
	});

	test("再送すると、失敗した分を置き換えて同じ内容を送り直す", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		act(() => result.current.ask(QUESTION));
		await control(0, (answer) =>
			answer.error(new BriefChatUnavailableError("HTTP 503")),
		);
		act(() => result.current.retry());
		expect(askBriefQuestion).toHaveBeenCalledTimes(2);
		expect(askBriefQuestion).toHaveBeenLastCalledWith(
			{ ...QUESTION, date: NOV_30, history: [] },
			expect.any(AbortSignal),
		);
		await control(1, (answer) => {
			answer.enqueue("回答");
			answer.close();
		});
		expect(result.current.turns).toEqual([
			{ ...QUESTION, answer: "回答", progress: { status: "completed" } },
		]);
	});

	test("回答が終わったあとの停止・再送は何もしない", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result } = renderBriefChat(askBriefQuestion);
		act(() => result.current.ask(QUESTION));
		await control(0, (answer) => answer.close());
		const completedTurns = result.current.turns;
		act(() => {
			result.current.stop();
			result.current.retry();
		});
		expect(askBriefQuestion).toHaveBeenCalledOnce();
		expect(result.current.turns).toBe(completedTurns);
	});

	test("日付が変わると、受信を止めて会話を空に戻し、新しい日付で質問できる", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result, rerender } = renderHook(
			({ date }) => useBriefChat(askBriefQuestion, date),
			{ initialProps: { date: NOV_30 } },
		);
		act(() => result.current.ask(QUESTION));
		rerender({ date: DEC_1 });
		expect(askBriefQuestion.mock.calls[0]?.[1].aborted).toBe(true);
		await control(0, (answer) => answer.enqueue("遅れ"));
		expect(result.current.turns).toEqual([]);
		act(() => result.current.ask(NEXT_QUESTION));
		expect(askBriefQuestion).toHaveBeenLastCalledWith(
			{ ...NEXT_QUESTION, date: DEC_1, history: [] },
			expect.any(AbortSignal),
		);
	});

	test("同じ日付で描画し直しても、会話を残して受信を続ける", async () => {
		const { askBriefQuestion, control } = createControllableAsk();
		const { result, rerender } = renderHook(
			({ date }) => useBriefChat(askBriefQuestion, date),
			{ initialProps: { date: NOV_30 } },
		);
		act(() => result.current.ask(QUESTION));
		rerender({ date: { ...NOV_30 } });
		await control(0, (answer) => answer.enqueue("続き"));
		expect(result.current.turns.at(-1)?.answer).toBe("続き");
	});
});
