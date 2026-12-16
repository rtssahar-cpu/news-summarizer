import { describe, expect, test } from "vitest";
import { createI18n } from "./create_i18n";
import { translateCategory, translateSource } from "./display_names";

const { t } = createI18n();

describe("translateCategory", () => {
	test("辞書にある分類のキーを表示名にする", () => {
		expect(translateCategory(t, "standoff_missile")).toBe(
			"スタンドオフミサイル",
		);
		expect(translateCategory(t, "contractor_mitsubishi_heavy")).toBe(
			"三菱重工業",
		);
	});

	test("辞書にない分類のキーは、キーをそのまま返す", () => {
		expect(translateCategory(t, "new_category")).toBe("new_category");
	});
});

describe("translateSource", () => {
	test("辞書にあるソースのキーを表示名にする", () => {
		expect(translateSource(t, "mod")).toBe("防衛省");
		expect(translateSource(t, "melco")).toBe("三菱電機");
	});

	test("辞書にないソースのキーは、キーをそのまま返す", () => {
		expect(translateSource(t, "new_source")).toBe("new_source");
	});
});
