import { describe, expect, test } from "vitest";
import { InvalidArticleApiResponseError } from "../../use_cases/errors";
import { parseArticleListResponse } from "./article_api_response";
import validResponse from "./fixtures/article_list_response.json";

// fixture の1件目を書き換えた応答を作る（fixture 自体は変えない）
const withFirstArticle = (overrides: Record<string, unknown>): unknown => ({
	...validResponse,
	articles: [{ ...validResponse.articles[0], ...overrides }],
});

describe("parseArticleListResponse", () => {
	test("バックエンドと同じ形の応答を記事の型に変換する", () => {
		const parsed = parseArticleListResponse(validResponse);
		expect(parsed.date).toBe("2026-11-18");
		expect(parsed.articles).toHaveLength(2);
		expect(parsed.articles[0]).toEqual({
			articleId: 1,
			source: "mod",
			url: "https://www.mod.go.jp/j/press/news/2026/11/18a.html",
			title: "お知らせ",
			publishedAt: new Date("2026-11-17T15:00:00Z"), // +09:00 を UTC にした時刻
			summaryText: "概要: お知らせ。",
			matchedCategories: ["standoff_missile", "contractor_mitsubishi_heavy"],
			mentionsPrice: true,
			mentionsIsrael: false,
			summarizedAt: new Date("2026-11-17T21:00:00Z"),
			translations: {
				en: { title: "Notice", summaryText: "Overview: Notice." },
				he: { title: "הודעה", summaryText: "סקירה: הודעה." },
			},
		});
		expect(parsed.articles[1]?.matchedCategories).toEqual([]);
		expect(parsed.articles[1]?.translations).toEqual({});
	});

	test("画面が知らない分類のキーも受け付ける", () => {
		const body = withFirstArticle({ matched_categories: ["new_category"] });
		expect(
			parseArticleListResponse(body).articles[0]?.matchedCategories,
		).toEqual(["new_category"]);
	});

	test("画面が対応していない言語の訳は読み捨てる", () => {
		const translation = { title: "Avis", summary_text: "Résumé" };
		const body = withFirstArticle({ translations: { fr: translation } });
		expect(parseArticleListResponse(body).articles[0]?.translations).toEqual(
			{},
		);
	});

	test.each([
		["JSONがオブジェクトでない", null],
		["date がない", { articles: [] }],
		["date が実在しない日", { date: "2026-02-30", articles: [] }],
		["項目が足りない", withFirstArticle({ title: undefined })],
		["translations がない", withFirstArticle({ translations: undefined })],
		[
			"訳の項目が足りない",
			withFirstArticle({ translations: { en: { title: "Notice" } } }),
		],
		["型が違う", withFirstArticle({ article_id: "1" })],
		[
			"日時に時差がない",
			withFirstArticle({ published_at: "2026-11-18T00:00:00" }),
		],
		["url が http(s) でない", withFirstArticle({ url: "javascript:alert(1)" })],
	])("%s なら InvalidArticleApiResponseError", (_, body) => {
		expect(() => parseArticleListResponse(body)).toThrow(
			InvalidArticleApiResponseError,
		);
	});
});
