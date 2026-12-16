import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createI18n } from "../i18n/create_i18n";
import { UnexpectedErrorGuard } from "./unexpected_error_guard";

const UNEXPECTED_ERROR_MESSAGE =
	"不具合が起きました。ページを読み込み直してください";

const ThrowingChild = (): never => {
	throw new Error("描画中の不具合");
};

const renderGuard = (child: ReactNode) =>
	render(
		<I18nextProvider i18n={createI18n()}>
			<UnexpectedErrorGuard>{child}</UnexpectedErrorGuard>
		</I18nextProvider>,
	);

afterEach(() => {
	vi.restoreAllMocks();
});

describe("UnexpectedErrorGuard", () => {
	test("エラーがなければ、中身をそのまま表示する", () => {
		renderGuard(<p>ブリーフ</p>);

		expect(screen.getByText("ブリーフ")).toBeDefined();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("描画中のエラーは、画面を不具合の文言に置き換える", () => {
		// React が受け止めたエラーを console に出すため、テストの出力から消す
		vi.spyOn(console, "error").mockImplementation(() => undefined);

		renderGuard(<ThrowingChild />);

		expect(screen.getByRole("alert").textContent).toBe(
			UNEXPECTED_ERROR_MESSAGE,
		);
	});

	test("受け止められなかった Promise のエラーは、画面を不具合の文言に置き換える", () => {
		renderGuard(<p>ブリーフ</p>);

		act(() => {
			window.dispatchEvent(new Event("unhandledrejection"));
		});

		expect(screen.getByRole("alert").textContent).toBe(
			UNEXPECTED_ERROR_MESSAGE,
		);
		expect(screen.queryByText("ブリーフ")).toBeNull();
	});
});
