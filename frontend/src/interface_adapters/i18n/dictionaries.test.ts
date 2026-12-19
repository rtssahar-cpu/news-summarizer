import { describe, expect, test } from "vitest";
import { createI18n, resources } from "./create_i18n";
import type { Dictionary } from "./dictionary";

type DictionaryNode = string | { readonly [key: string]: DictionaryNode };

/** 文言ごとの埋め込みの名前（例: ["chat.questionTooLong", ["length", "max"]]）。語順は言語で変わるため並べ替える */
const listPlaceholders = (
	node: DictionaryNode,
	path = "",
): readonly (readonly [string, readonly string[]])[] =>
	typeof node === "string"
		? [
				[
					path,
					[...node.matchAll(/\{\{(\w+)\}\}/g)]
						.map(([, name]) => name ?? "")
						.sort(),
				],
			]
		: Object.entries(node).flatMap(([key, child]) =>
				listPlaceholders(child, path === "" ? key : `${path}.${key}`),
			);

const translations: readonly (readonly [string, Dictionary])[] = [
	["en", resources.en.translation],
	["he", resources.he.translation],
];

describe.each(translations)("%s の辞書", (language, dictionary) => {
	test("埋め込む値の名前が、日本語の辞書と揃っている", () => {
		expect(Object.fromEntries(listPlaceholders(dictionary))).toEqual(
			Object.fromEntries(listPlaceholders(resources.ja.translation)),
		);
	});

	test.each([1, 2, 3])(
		"件数が %i のときも、その言語の文言を出す",
		async (count) => {
			const i18n = createI18n();
			await i18n.changeLanguage(language);

			expect(i18n.t("brief.uncategorized", { count })).toBe(
				dictionary.brief.uncategorized.replace("{{count}}", String(count)),
			);
		},
	);
});
