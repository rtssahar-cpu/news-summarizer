import { describe, expect, test } from "vitest";
import { hasMatchedCategory, type SummarizedArticle } from "./article";

const buildArticle = (
	overrides: Partial<SummarizedArticle> = {},
): SummarizedArticle => ({
	articleId: 1,
	source: "mod",
	url: "https://example.com/articles/1",
	title: "記事のタイトル",
	publishedAt: new Date("2026-11-30T00:00:00Z"),
	summaryText: "記事の要約",
	matchedCategories: [],
	mentionsPrice: false,
	mentionsIsrael: false,
	summarizedAt: new Date("2026-11-30T01:00:00Z"),
	...overrides,
});

describe("hasMatchedCategory", () => {
	test("分類が1つ以上あれば true", () => {
		const article = buildArticle({ matchedCategories: ["standoff_missile"] });
		expect(hasMatchedCategory(article)).toBe(true);
	});

	test("分類が複数あっても true", () => {
		const article = buildArticle({
			matchedCategories: ["standoff_missile", "air_defense_system"],
		});
		expect(hasMatchedCategory(article)).toBe(true);
	});

	test("画面が知らない分類のキーでも true（バックエンドで分類が増えた場合）", () => {
		const article = buildArticle({ matchedCategories: ["new_category"] });
		expect(hasMatchedCategory(article)).toBe(true);
	});

	test("分類がなければ false", () => {
		expect(hasMatchedCategory(buildArticle())).toBe(false);
	});
});
