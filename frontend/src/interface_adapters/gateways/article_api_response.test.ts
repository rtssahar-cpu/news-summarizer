import { describe, expect, test } from "vitest";
import { InvalidArticleApiResponseError } from "../../use_cases/errors";
import { parseArticleListResponse } from "./article_api_response";
import validResponse from "./fixtures/article_list_response.json";

// fixture の1件目を書き換えた応答を作る（fixture 自体は変えない）
const withFirstArticle = (overrides: Record<string, unknown>): unknown => ({
	...validResponse,
	articles: [{ ...validResponse.articles[0], ...overrides }],
});

// fixture の要点を書き換えた応答を作る
const withOverview = (overview: unknown): unknown => ({
	...validResponse,
	overview,
});

const CONCLUSION = validResponse.overview.conclusion;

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

	test("今日の要点を変換する", () => {
		expect(parseArticleListResponse(validResponse).overview).toEqual({
			conclusion: { ja: "結論。", en: "Conclusion.", he: "מסקנה." },
			items: [
				{
					articleIds: [1, 2],
					headline: { ja: "見出し", en: "Headline", he: "כותרת" },
					detail: { ja: "詳細。", en: "Detail.", he: "פירוט." },
				},
			],
		});
	});

	test("要点がない日は null、項目が0件の日は結論だけにする", () => {
		expect(parseArticleListResponse(withOverview(null)).overview).toBeNull();
		expect(
			parseArticleListResponse(
				withOverview({ conclusion: CONCLUSION, items: [] }),
			).overview,
		).toEqual({ conclusion: CONCLUSION, items: [] });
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
		["date がない", { ...validResponse, date: undefined }],
		["date が実在しない日", { ...validResponse, date: "2026-02-30" }],
		["項目が足りない", withFirstArticle({ title: undefined })],
		["translations がない", withFirstArticle({ translations: undefined })],
		[
			"訳の項目が足りない",
			withFirstArticle({ translations: { en: { title: "Notice" } } }),
		],
		["overview がない", withOverview(undefined)],
		[
			"要点の文に足りない言語がある",
			withOverview({ conclusion: { ja: "結論。", en: "End." }, items: [] }),
		],
		[
			"要点の項目に記事のidがない",
			withOverview({
				conclusion: CONCLUSION,
				items: [{ headline: CONCLUSION, detail: CONCLUSION }],
			}),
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
