import { describe, expect, test } from "vitest";
import type { SummarizedArticle } from "../entities/article";
import type { CalendarDate } from "../entities/calendar_date";
import { buildDailyBrief, createLoadDailyBrief } from "./daily_brief";
import type { SummarizedArticleReader } from "./summarized_article_reader";

const TARGET_DATE: CalendarDate = { year: 2026, month: 11, day: 30 };

const buildArticle = (
	articleId: number,
	matchedCategories: readonly string[],
): SummarizedArticle => ({
	articleId,
	source: "mod",
	url: `https://example.com/articles/${articleId}`,
	title: `記事${articleId}`,
	publishedAt: new Date("2026-11-30T00:00:00Z"),
	summaryText: "記事の要約",
	matchedCategories,
	mentionsPrice: false,
	mentionsIsrael: false,
	summarizedAt: new Date("2026-11-30T01:00:00Z"),
	translations: {},
});

describe("buildDailyBrief", () => {
	test("分類あり・なしに分け、それぞれ元の並び順を保つ", () => {
		const articles = [
			buildArticle(1, ["standoff_missile"]),
			buildArticle(2, []),
			buildArticle(3, ["air_defense_system"]),
			buildArticle(4, []),
		];
		const brief = buildDailyBrief(TARGET_DATE, articles);
		expect(brief.date).toEqual(TARGET_DATE);
		expect(brief.categorizedArticles.map((a) => a.articleId)).toEqual([1, 3]);
		expect(brief.uncategorizedArticles.map((a) => a.articleId)).toEqual([2, 4]);
	});

	test("記事が0件なら両方とも空", () => {
		const brief = buildDailyBrief(TARGET_DATE, []);
		expect(brief.categorizedArticles).toEqual([]);
		expect(brief.uncategorizedArticles).toEqual([]);
	});
});

describe("createLoadDailyBrief", () => {
	test("指定した日の記事を読み出してブリーフにする", async () => {
		const requestedDates: CalendarDate[] = [];
		const reader: SummarizedArticleReader = {
			readSummarizedArticles: async (date) => {
				requestedDates.push(date);
				return [buildArticle(1, ["standoff_missile"]), buildArticle(2, [])];
			},
		};
		const brief = await createLoadDailyBrief(reader)(TARGET_DATE);
		expect(requestedDates).toEqual([TARGET_DATE]);
		expect(brief.categorizedArticles.map((a) => a.articleId)).toEqual([1]);
		expect(brief.uncategorizedArticles.map((a) => a.articleId)).toEqual([2]);
	});

	test("読み出しのエラーはそのまま投げる", async () => {
		const readError = new Error("読み出しに失敗");
		const reader: SummarizedArticleReader = {
			readSummarizedArticles: () => Promise.reject(readError),
		};
		await expect(createLoadDailyBrief(reader)(TARGET_DATE)).rejects.toBe(
			readError,
		);
	});
});
