import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createI18n } from "../i18n/create_i18n";
import { NarrowBriefLayout } from "./narrow_brief_layout";

const renderLayout = (chat: ReactNode) =>
	render(
		<I18nextProvider i18n={createI18n()}>
			<NarrowBriefLayout brief={<p>ブリーフ</p>} chat={chat} />
		</I18nextProvider>,
	);

const clickButton = (name: string) =>
	fireEvent.click(screen.getByRole("button", { name }));

describe("NarrowBriefLayout", () => {
	beforeEach(() => {
		// jsdom の dialog には showModal・close がない。全画面の表示や Esc はブラウザで確認し、ここでは開閉だけを見る
		Object.assign(HTMLDialogElement.prototype, {
			showModal(this: HTMLDialogElement) {
				this.open = true;
			},
			close(this: HTMLDialogElement) {
				this.open = false;
			},
		});
	});
	afterEach(() => {
		Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
		Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
	});

	test("最初は閉じていて、ボタンで開閉でき、書きかけの質問が残る", () => {
		renderLayout(<textarea />);
		expect(screen.queryByRole("dialog")).toBeNull();

		clickButton("AIに質問");
		expect(screen.getByRole("dialog", { name: "AIに質問" })).toBeDefined();
		fireEvent.change(screen.getByRole("textbox"), {
			target: { value: "書きかけ" },
		});
		clickButton("対話欄を閉じる");
		expect(screen.queryByRole("dialog")).toBeNull();

		clickButton("AIに質問");
		expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe(
			"書きかけ",
		);
	});

	test("対話欄が null なら、ブリーフだけを表示する", () => {
		renderLayout(null);
		expect(screen.getByText("ブリーフ")).toBeDefined();
		expect(screen.queryByRole("button", { name: "AIに質問" })).toBeNull();
	});
});
