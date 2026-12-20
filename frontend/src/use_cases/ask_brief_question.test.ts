import { describe, expect, test, vi } from "vitest";
import { InvalidInputError } from "../entities/application_error";
import {
	createAskBriefQuestion,
	MAX_HISTORY_EXCHANGES,
	MAX_HISTORY_TEXT_LENGTH,
	MAX_QUESTION_LENGTH,
} from "./ask_brief_question";
import type {
	BriefChatResponder,
	BriefQuestion,
	ChatExchange,
} from "./brief_chat_responder";
import { InvalidBriefQuestionError } from "./errors";

const BASE_QUESTION: BriefQuestion = {
	date: { year: 2026, month: 12, day: 18 },
	history: [],
	question: "要点は？",
	model: "sonnet",
	effort: "low",
	language: "ja",
};

const setUp = () => {
	const streamAnswer = vi.fn<BriefChatResponder["streamAnswer"]>(
		async function* () {
			yield "回答の";
			yield "全文";
		},
	);
	const ask = createAskBriefQuestion({ streamAnswer });
	const signal = new AbortController().signal;
	const sentHistory = (history: readonly ChatExchange[]) => {
		ask({ ...BASE_QUESTION, history }, signal);
		return streamAnswer.mock.calls[0]?.[0].history;
	};
	return { ask, signal, streamAnswer, sentHistory };
};

describe("createAskBriefQuestion", () => {
	test("上限内の質問はそのまま渡し、回答を順に返す", async () => {
		const { ask, signal, streamAnswer } = setUp();
		const question = {
			...BASE_QUESTION,
			history: [{ question: "Q", answer: "A" }],
		};

		const pieces: string[] = [];
		for await (const piece of ask(question, signal)) {
			pieces.push(piece);
		}

		expect(pieces).toEqual(["回答の", "全文"]);
		expect(streamAnswer).toHaveBeenCalledExactlyOnceWith(question, signal);
	});

	test("質問の前後の空白を除いてから文字数を数える（絵文字も1文字）", () => {
		const { ask, signal, streamAnswer } = setUp();
		const longest = "🚀".repeat(MAX_QUESTION_LENGTH);

		ask({ ...BASE_QUESTION, question: ` ${longest}\n` }, signal);

		expect(streamAnswer.mock.calls[0]?.[0].question).toBe(longest);
	});

	test.each([
		["空白だけ", " \n"],
		["上限より長い", "あ".repeat(MAX_QUESTION_LENGTH + 1)],
	])("質問が%sなら、送らずに入力の誤りにする", (_, question) => {
		const { ask, signal, streamAnswer } = setUp();

		const act = () => ask({ ...BASE_QUESTION, question }, signal);

		expect(act).toThrow(InvalidBriefQuestionError);
		expect(act).toThrow(InvalidInputError);
		expect(streamAnswer).not.toHaveBeenCalled();
	});

	test("履歴が上限より多ければ、古い組から外す", () => {
		const history = Array.from(
			{ length: MAX_HISTORY_EXCHANGES + 2 },
			(_, index) => ({ question: `Q${index}`, answer: `A${index}` }),
		);

		expect(setUp().sentHistory(history)).toEqual(history.slice(2));
	});

	test("長すぎる回答は、絵文字を壊さずに先頭だけを送る", () => {
		const answer = "🚀".repeat(MAX_HISTORY_TEXT_LENGTH + 1);

		expect(setUp().sentHistory([{ question: "Q", answer }])).toEqual([
			{ question: "Q", answer: "🚀".repeat(MAX_HISTORY_TEXT_LENGTH) },
		]);
	});

	test("回答が空の組は、質問ごと外す", () => {
		const answered = { question: "Q2", answer: "A2" };

		expect(
			setUp().sentHistory([{ question: "Q1", answer: " " }, answered]),
		).toEqual([answered]);
	});
});
