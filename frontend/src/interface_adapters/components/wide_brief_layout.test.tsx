import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createI18n } from "../i18n/create_i18n";
import { WideBriefLayout } from "./wide_brief_layout";

const renderLayout = (chat: ReactNode, hasChatColumn: boolean) =>
	render(
		<I18nextProvider i18n={createI18n()}>
			<WideBriefLayout
				brief={<p>ブリーフ</p>}
				chat={chat}
				hasChatColumn={hasChatColumn}
			/>
		</I18nextProvider>,
	);

/** hidden の要素はロールで見つからないため、見えているかの判定に使える */
const isChatVisible = () => screen.queryByRole("textbox") !== null;

describe("WideBriefLayout", () => {
	beforeEach(() => {
		// jsdom には ResizeObserver がない。幅の計算はブラウザで確認し、ここでは開閉だけを見る
		vi.stubGlobal(
			"ResizeObserver",
			class {
				observe() {}
				unobserve() {}
				disconnect() {}
			},
		);
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		window.localStorage.clear();
	});

	test("最初は開いていて、閉じて開き直しても書きかけの質問が残る", () => {
		renderLayout(<textarea />, true);
		fireEvent.change(screen.getByRole("textbox"), {
			target: { value: "書きかけ" },
		});
		fireEvent.click(screen.getByRole("button", { name: "対話欄を閉じる" }));
		expect(isChatVisible()).toBe(false);
		expect(screen.queryByRole("separator")).toBeNull();

		const openButton = screen.getByRole("button", { name: "AIに質問" });
		expect(openButton.getAttribute("aria-expanded")).toBe("false");
		fireEvent.click(openButton);
		expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe(
			"書きかけ",
		);
	});

	test("読み込み中（対話欄が null）は、列の場所と開閉のボタンを残す", () => {
		renderLayout(null, true);
		expect(screen.getByRole("separator")).toBeDefined();
		expect(
			screen.getByRole("button", { name: "対話欄を閉じる" }),
		).toBeDefined();
	});

	test("質問できない日は、対話欄も開閉のボタンも出さない", () => {
		renderLayout(<textarea />, false);
		expect(screen.getByText("ブリーフ")).toBeDefined();
		expect(isChatVisible()).toBe(false);
		expect(
			screen.queryByRole("button", { name: /対話欄|AIに質問/ }),
		).toBeNull();
		expect(screen.queryByRole("separator")).toBeNull();
	});
});
