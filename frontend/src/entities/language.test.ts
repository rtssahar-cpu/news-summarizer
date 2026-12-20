import { describe, expect, test } from "vitest";
import { resolveLanguage } from "./language";

describe("resolveLanguage", () => {
	test("前に選んだ言語を、ブラウザの言語設定より優先する", () => {
		expect(resolveLanguage("he", ["ja", "en"])).toBe("he");
	});

	test.each([null, "", "fr"])(
		"前に選んだ言語が %j なら、ブラウザの言語設定に合わせる",
		(savedLanguage) => {
			expect(resolveLanguage(savedLanguage, ["ja"])).toBe("ja");
		},
	);

	test.each([
		[["he-IL", "en-US"], "he"],
		[["EN-us"], "en"],
		[["fr-FR", "ja-JP", "en"], "ja"],
	] as const)(
		"ブラウザの言語設定が %j なら %s",
		(browserLanguages, expected) => {
			expect(resolveLanguage(null, browserLanguages)).toBe(expected);
		},
	);

	test.each([[[]], [["fr-FR", "de"]]])(
		"対応する言語がブラウザの言語設定 %j になければ、英語",
		(browserLanguages) => {
			expect(resolveLanguage(null, browserLanguages)).toBe("en");
		},
	);
});
