import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test, vi } from "vitest";
import type { CalendarDate } from "../../entities/calendar_date";
import type { AskBriefQuestion } from "../../use_cases/ask_brief_question";
import { BriefChatUnavailableError } from "../../use_cases/errors";
import { useBriefChat } from "../hooks/use_brief_chat";
import { createI18n } from "../i18n/create_i18n";
import { BriefChatPanel } from "./brief_chat_panel";

const DEC_18: CalendarDate = { year: 2026, month: 12, day: 18 };
const DEC_19: CalendarDate = { year: 2026, month: 12, day: 19 };

const answerWith: AskBriefQuestion = async function* ({ question }) {
	yield `${question}への`;
	yield "回答";
};
const failToAnswer: AskBriefQuestion = async function* () {
	yield "途中";
	throw new BriefChatUnavailableError("HTTP 503");
};
/** 少しだけ答えて、中断されるまで待つ */
const answerUntilAborted: AskBriefQuestion = async function* (_, signal) {
	yield "途中";
	await new Promise<void>((resolve) => {
		signal.addEventListener("abort", () => resolve());
	});
};

/** 画面と同じく、対話欄の外側で会話を持つ */
const PanelWithChat = ({
	askBriefQuestion,
	date,
}: {
	readonly askBriefQuestion: AskBriefQuestion;
	readonly date: CalendarDate;
}) => (
	<BriefChatPanel chat={useBriefChat(askBriefQuestion, date)} date={date} />
);

const renderPanel = (implementation: AskBriefQuestion) => {
	const askBriefQuestion = vi.fn<AskBriefQuestion>(implementation);
	const i18n = createI18n();
	const panel = (date: CalendarDate) => (
		<I18nextProvider i18n={i18n}>
			<PanelWithChat askBriefQuestion={askBriefQuestion} date={date} />
		</I18nextProvider>
	);
	const { rerender } = render(panel(DEC_18));
	return {
		askBriefQuestion,
		changeDate: (date: CalendarDate) => rerender(panel(date)),
	};
};

const ask = (question: string) => {
	fireEvent.change(screen.getByRole("textbox"), {
		target: { value: question },
	});
	fireEvent.click(screen.getByRole("button", { name: "送信" }));
};

describe("BriefChatPanel", () => {
	test("質問と回答を古い順に並べ、前のやり取りを履歴として送る", async () => {
		const { askBriefQuestion } = renderPanel(answerWith);
		ask("質問1");
		await screen.findByText("質問1への回答");
		ask("質問2");
		await screen.findByText("質問2への回答");

		expect(
			screen.getAllByRole("listitem").map((item) => item.textContent),
		).toEqual(["質問1質問1への回答", "質問2質問2への回答"]);
		expect(askBriefQuestion.mock.lastCall?.[0]).toEqual({
			date: DEC_18,
			question: "質問2",
			model: "sonnet",
			effort: "low",
			language: "ja",
			history: [{ question: "質問1", answer: "質問1への回答" }],
		});
	});

	test("回答中に停止すると、届いた分を残し、次の質問を送れるようになる", async () => {
		renderPanel(answerUntilAborted);
		ask("質問1");
		await screen.findByText("途中");
		fireEvent.click(screen.getByRole("button", { name: "停止" }));

		expect(screen.getByText("途中")).toBeDefined();
		expect(screen.getByText("回答を停止しました")).toBeDefined();
		expect(screen.queryByRole("button", { name: "停止" })).toBeNull();
	});

	test("失敗した質問を再送すると、新しい回答に置き換わる", async () => {
		const { askBriefQuestion } = renderPanel(failToAnswer);
		ask("質問1");
		const retryButton = await screen.findByRole("button", { name: "再送" });
		askBriefQuestion.mockImplementation(answerWith);
		fireEvent.click(retryButton);

		expect(await screen.findByText("質問1への回答")).toBeDefined();
		expect(screen.queryByText("途中")).toBeNull();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("再送のボタンは、最後の質問だけに出す", async () => {
		const { askBriefQuestion } = renderPanel(failToAnswer);
		ask("質問1");
		await screen.findByRole("button", { name: "再送" });
		askBriefQuestion.mockImplementation(answerWith);
		ask("質問2");
		await screen.findByText("質問2への回答");

		expect(screen.getByRole("alert")).toBeDefined();
		expect(screen.queryByRole("button", { name: "再送" })).toBeNull();
	});

	test("日付が変わると、会話を空に戻し、前の日付のやり取りを送らない", async () => {
		const { askBriefQuestion, changeDate } = renderPanel(answerWith);
		ask("質問1");
		await screen.findByText("質問1への回答");
		fireEvent.change(screen.getByRole("textbox"), {
			target: { value: "書きかけ" },
		});
		changeDate(DEC_19);

		expect(screen.queryByRole("listitem")).toBeNull();
		expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("");
		ask("質問2");
		await screen.findByText("質問2への回答");
		expect(askBriefQuestion.mock.lastCall?.[0]).toMatchObject({
			date: DEC_19,
			history: [],
		});
	});
});
