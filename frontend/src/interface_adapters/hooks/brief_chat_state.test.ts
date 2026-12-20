import { describe, expect, test } from "vitest";
import { BriefChatUnavailableError } from "../../use_cases/errors";
import {
	type BriefChatAction,
	type BriefChatState,
	briefChatReducer,
	type ChatQuestion,
	toChatHistory,
} from "./brief_chat_state";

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
const ERROR = new BriefChatUnavailableError("HTTP 503");

const ASKED: BriefChatAction = { type: "asked", question: QUESTION };
const ASKED_NEXT: BriefChatAction = { type: "asked", question: NEXT_QUESTION };
const RETRIED: BriefChatAction = { type: "retried" };
const COMPLETED: BriefChatAction = {
	type: "answerEnded",
	progress: { status: "completed" },
};
const STOPPED: BriefChatAction = {
	type: "answerEnded",
	progress: { status: "stopped" },
};
const FAILED: BriefChatAction = {
	type: "answerEnded",
	progress: { status: "failed", error: ERROR },
};
const received = (text: string): BriefChatAction => ({
	type: "answerReceived",
	text,
});

const play = (...actions: readonly BriefChatAction[]): BriefChatState =>
	actions.reduce(briefChatReducer, []);

describe("briefChatReducer", () => {
	test("質問すると、回答が空の回答中になる", () => {
		expect(play(ASKED)).toEqual([
			{ ...QUESTION, answer: "", progress: { status: "answering" } },
		]);
	});

	test("届いた文字を順につなげ、最後まで届いたら完了になる", () => {
		expect(play(ASKED, received("要点は"), received("2つ"), COMPLETED)).toEqual(
			[{ ...QUESTION, answer: "要点は2つ", progress: { status: "completed" } }],
		);
	});

	test.each([
		["停止", STOPPED, { status: "stopped" }],
		["失敗", FAILED, { status: "failed", error: ERROR }],
	])("%sしても、途中までの回答を残す", (_name, ended, progress) => {
		expect(play(ASKED, received("途中"), ended)).toEqual([
			{ ...QUESTION, answer: "途中", progress },
		]);
	});

	test("再送すると、失敗した分を同じ質問の回答中に置き換える", () => {
		expect(play(ASKED, received("途中"), FAILED, RETRIED)).toEqual(play(ASKED));
	});

	test("前のやり取りを変えずに、次の質問を後ろに足す", () => {
		const firstExchange = play(ASKED, received("回答"), COMPLETED);
		expect(
			[ASKED_NEXT, received("続き")].reduce(briefChatReducer, firstExchange),
		).toEqual([
			...firstExchange,
			{ ...NEXT_QUESTION, answer: "続き", progress: { status: "answering" } },
		]);
	});

	test("空に戻すと、回答中でも会話がすべて消える", () => {
		expect(play(ASKED, COMPLETED, ASKED_NEXT, { type: "cleared" })).toEqual([]);
	});

	test.each([
		["回答中の質問", play(ASKED), ASKED_NEXT],
		["停止したあとに届いた文字", play(ASKED, STOPPED), received("遅れ")],
		["停止したあとの完了", play(ASKED, STOPPED), COMPLETED],
		["失敗していないときの再送", play(ASKED, COMPLETED), RETRIED],
		["会話がないときの再送", play(), RETRIED],
	])("%sは無視する", (_name, state, action) => {
		expect(briefChatReducer(state, action)).toBe(state);
	});
});

describe("toChatHistory", () => {
	test("最後まで届いた回答だけを、古い順に返す", () => {
		const state = play(
			...[ASKED, received("回答1"), COMPLETED],
			...[ASKED, received("途中"), STOPPED],
			...[ASKED, received("途中"), FAILED],
			...[ASKED_NEXT, received("回答2"), COMPLETED],
			ASKED,
		);
		expect(toChatHistory(state)).toEqual([
			{ question: "要点は？", answer: "回答1" },
			{ question: "詳しく", answer: "回答2" },
		]);
	});
});
