import { afterEach, describe, expect, test, vi } from "vitest";
import { readPreferredLanguage, saveLanguage } from "./language_preference";

const stubBrowserLanguages = (languages: readonly string[]) =>
	vi.spyOn(window.navigator, "languages", "get").mockReturnValue(languages);

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	window.localStorage.clear();
});

describe("readPreferredLanguage", () => {
	test("選んだ言語がなければブラウザの言語設定に合わせ、その言語は保存しない", () => {
		stubBrowserLanguages(["he-IL", "en"]);

		expect(readPreferredLanguage()).toBe("he");
		expect(window.localStorage.length).toBe(0);
	});

	test("保存した言語を、次に開いたときに使う", () => {
		stubBrowserLanguages(["he-IL"]);

		saveLanguage("ja");

		expect(readPreferredLanguage()).toBe("ja");
	});

	test("保存が禁止されていても、ブラウザの言語設定に合わせる", () => {
		stubBrowserLanguages(["en-US"]);
		const deny = () => {
			throw new DOMException("denied", "SecurityError");
		};
		vi.stubGlobal("localStorage", { getItem: deny, setItem: deny });

		saveLanguage("ja");

		expect(readPreferredLanguage()).toBe("en");
	});
});
