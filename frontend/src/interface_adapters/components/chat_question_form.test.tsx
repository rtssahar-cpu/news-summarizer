import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test, vi } from "vitest";
import type { ChatQuestion } from "../hooks/brief_chat_state";
import { createI18n } from "../i18n/create_i18n";
import { ChatQuestionForm } from "./chat_question_form";

const renderForm = ({ isAnswering = false } = {}) => {
	const onSubmit = vi.fn<(question: ChatQuestion) => void>();
	const onStop = vi.fn<() => void>();
	render(
		<I18nextProvider i18n={createI18n()}>
			<ChatQuestionForm
				isAnswering={isAnswering}
				onSubmit={onSubmit}
				onStop={onStop}
			/>
		</I18nextProvider>,
	);
	return { onSubmit, onStop };
};

const input = () =>
	screen.getByRole<HTMLTextAreaElement>("textbox", { name: "AIへの質問" });
const sendButton = () =>
	screen.getByRole<HTMLButtonElement>("button", { name: "送信" });
const type = (value: string) =>
	fireEvent.change(input(), { target: { value } });

describe("ChatQuestionForm", () => {
	test("送信のボタンで、前後の空白を除いた質問を送り、入力欄を空にする", () => {
		const { onSubmit } = renderForm();
		type("  UUVとは\n");
		fireEvent.click(sendButton());

		expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
			question: "UUVとは",
			model: "sonnet",
			effort: "low",
			language: "ja",
		});
		expect(input().value).toBe("");
	});

	test("入力した文の向きに合わせ、空のときは画面の向きのままにする", () => {
		renderForm();
		expect(input().hasAttribute("dir")).toBe(false);

		type("NEC: מה המחיר?");
		expect(input().dir).toBe("rtl");

		type("NECの発表は？");
		expect(input().dir).toBe("ltr");
	});

	test.each([{ ctrlKey: true }, { metaKey: true }])(
		"%o と Enter で送る",
		(modifier) => {
			const { onSubmit } = renderForm();
			type("UUVとは");
			fireEvent.keyDown(input(), { key: "Enter", ...modifier });

			expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
				question: "UUVとは",
				model: "sonnet",
				effort: "low",
				language: "ja",
			});
		},
	);

	test("選んだモデルと考える量で送り、次の質問にも引き継ぐ", () => {
		const { onSubmit } = renderForm();
		fireEvent.change(screen.getByRole("combobox", { name: "モデル" }), {
			target: { value: "opus" },
		});
		fireEvent.change(screen.getByRole("combobox", { name: "考える量" }), {
			target: { value: "high" },
		});
		type("1問目");
		fireEvent.click(sendButton());
		type("2問目");
		fireEvent.click(sendButton());

		const options = { model: "opus", effort: "high", language: "ja" };
		expect(onSubmit.mock.calls).toEqual([
			[{ question: "1問目", ...options }],
			[{ question: "2問目", ...options }],
		]);
	});

	test("Enter だけでは送らず、改行を妨げない", () => {
		const { onSubmit } = renderForm();
		type("UUVとは");
		const event = createEvent.keyDown(input(), { key: "Enter" });
		fireEvent(input(), event);

		expect(onSubmit).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(false);
	});

	test("日本語の変換中は、Ctrl+Enter でも送らない", () => {
		const { onSubmit } = renderForm();
		type("ぼうえい");
		fireEvent.keyDown(input(), {
			key: "Enter",
			ctrlKey: true,
			isComposing: true,
		});

		expect(onSubmit).not.toHaveBeenCalled();
	});

	test("空白だけの質問は送れない", () => {
		const { onSubmit } = renderForm();
		type(" \n ");
		fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true });

		expect(sendButton().disabled).toBe(true);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test("絵文字も1文字と数えて、1,000文字までは送れる", () => {
		renderForm();
		type("🚢".repeat(1_000));

		expect(sendButton().disabled).toBe(false);
	});

	test("1,000文字を超えたら、今の文字数を伝え、送れなくする", () => {
		const { onSubmit } = renderForm();
		type("あ".repeat(1_001));
		fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true });

		expect(
			screen.getByText("質問は1000文字以内にしてください（今は1001文字）"),
		).toBeDefined();
		expect(input().getAttribute("aria-invalid")).toBe("true");
		expect(sendButton().disabled).toBe(true);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test("回答中は、入力を残したまま送れず、停止のボタンで止める", () => {
		const { onSubmit, onStop } = renderForm({ isAnswering: true });
		type("次の質問");
		fireEvent.keyDown(input(), { key: "Enter", ctrlKey: true });
		fireEvent.click(screen.getByRole("button", { name: "停止" }));

		expect(onSubmit).not.toHaveBeenCalled();
		expect(input().value).toBe("次の質問");
		expect(sendButton().disabled).toBe(true);
		expect(onStop).toHaveBeenCalledOnce();
	});

	test("回答中でなければ、停止のボタンを出さない", () => {
		renderForm();

		expect(screen.queryByRole("button", { name: "停止" })).toBeNull();
	});
});
