import { describe, expect, test } from "vitest";
import { createI18n } from "./create_i18n";

describe("createI18n", () => {
	test("日本語の辞書で、作った直後から文言を返す", () => {
		const i18n = createI18n();

		expect(i18n.language).toBe("ja");
		expect(i18n.t("brief.previousDay")).toBe("前日");
	});

	test("最初の言語を指定すると、作った直後からその言語の文言を返す", () => {
		const i18n = createI18n("en");

		expect(i18n.language).toBe("en");
		expect(i18n.t("brief.previousDay")).toBe("Previous day");
	});

	test("文言に値を埋め込む", () => {
		const i18n = createI18n();

		expect(i18n.t("brief.heading", { date: "12月16日（水）" })).toBe(
			"12月16日（水） 防衛ブリーフ",
		);
		expect(i18n.t("brief.uncategorized", { count: 3 })).toBe("その他（3件）");
	});

	test("埋め込む値をエスケープしない（React が表示時にエスケープするため）", () => {
		const i18n = createI18n();

		expect(i18n.t("brief.heading", { date: "<b>" })).toBe("<b> 防衛ブリーフ");
	});

	test("作るたびに別のインスタンスになり、言語の変更が他に影響しない", async () => {
		const first = createI18n();
		const second = createI18n();

		await first.changeLanguage("en");

		expect(second.language).toBe("ja");
	});
});
