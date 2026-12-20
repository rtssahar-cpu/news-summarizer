import { describe, expect, test } from "vitest";
import type { SummarizedArticle } from "../entities/article";
import type { CalendarDate } from "../entities/calendar_date";
import { buildDailyBrief, createLoadDailyBrief } from "./daily_brief";
import type { SummarizedDayReader } from "./summarized_day_reader";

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
		const brief = buildDailyBrief(TARGET_DATE, {
			articles,
			overview: null,
		});
		expect(brief.date).toEqual(TARGET_DATE);
		expect(brief.categorizedArticles.map((a) => a.articleId)).toEqual([1, 3]);
		expect(brief.uncategorizedArticles.map((a) => a.articleId)).toEqual([2, 4]);
	});

	test("記事が0件なら両方とも空", () => {
		const brief = buildDailyBrief(TARGET_DATE, {
			articles: [],
			overview: null,
		});
		expect(brief.categorizedArticles).toEqual([]);
		expect(brief.uncategorizedArticles).toEqual([]);
	});

	test("要点がない日は、要点を null のままにする", () => {
		const brief = buildDailyBrief(TARGET_DATE, {
			articles: [buildArticle(1, [])],
			overview: null,
		});
		expect(brief.overview).toBeNull();
	});

	test("要点の項目に、分類の有無によらず元の記事を結び付け、その日の記事にないidは除く", () => {
		const text = { ja: "文", en: "Text", he: "טקסט" };
		const categorized = buildArticle(1, ["standoff_missile"]);
		const uncategorized = buildArticle(2, []);
		const brief = buildDailyBrief(TARGET_DATE, {
			articles: [categorized, uncategorized],
			overview: {
				conclusion: text,
				items: [{ articleIds: [2, 99, 1], headline: text, detail: text }],
			},
		});
		expect(brief.overview).toEqual({
			conclusion: text,
			items: [
				{
					headline: text,
					detail: text,
					articles: [uncategorized, categorized],
				},
			],
		});
	});
});

describe("createLoadDailyBrief", () => {
	test("指定した日の記事を読み出してブリーフにする", async () => {
		const requestedDates: CalendarDate[] = [];
		const reader: SummarizedDayReader = {
			readSummarizedDay: async (date) => {
				requestedDates.push(date);
				return {
					articles: [
						buildArticle(1, ["standoff_missile"]),
						buildArticle(2, []),
					],
					overview: null,
				};
			},
		};
		const brief = await createLoadDailyBrief(reader)(TARGET_DATE);
		expect(requestedDates).toEqual([TARGET_DATE]);
		expect(brief.categorizedArticles.map((a) => a.articleId)).toEqual([1]);
		expect(brief.uncategorizedArticles.map((a) => a.articleId)).toEqual([2]);
	});

	test("読み出しのエラーはそのまま投げる", async () => {
		const readError = new Error("読み出しに失敗");
		const reader: SummarizedDayReader = {
			readSummarizedDay: () => Promise.reject(readError),
		};
		await expect(createLoadDailyBrief(reader)(TARGET_DATE)).rejects.toBe(
			readError,
		);
	});
});
