import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, test } from "vitest";
import { createI18n } from "../i18n/create_i18n";
import { readPreferredLanguage } from "../i18n/language_preference";
import { LanguageSwitcher } from "./language_switcher";

const renderSwitcher = () =>
	render(
		<I18nextProvider i18n={createI18n()}>
			<LanguageSwitcher />
		</I18nextProvider>,
	);

const pressedNames = () =>
	screen
		.getAllByRole("button", { pressed: true })
		.map((button) => button.textContent);

afterEach(() => {
	window.localStorage.clear();
});

describe("LanguageSwitcher", () => {
	test("3つの言語をその言語自身の表記で並べ、今の言語を選択中にする", () => {
		renderSwitcher();

		expect(
			screen.getAllByRole("button").map((button) => button.textContent),
		).toEqual(["日本語", "English", "עברית"]);
		expect(pressedNames()).toEqual(["日本語"]);
	});

	test("押した言語に切り替え、次に開いたときのために覚える", async () => {
		renderSwitcher();

		fireEvent.click(screen.getByRole("button", { name: "עברית" }));

		expect(await screen.findByRole("group", { name: "שפה" })).toBeDefined();
		expect(pressedNames()).toEqual(["עברית"]);
		expect(readPreferredLanguage()).toBe("he");
	});
});
