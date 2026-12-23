import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test } from "vitest";
import type { SummarizedArticle } from "../../entities/article";
import type { CalendarDate } from "../../entities/calendar_date";
import { buildDailyBrief } from "../../use_cases/daily_brief";
import { createI18n } from "../i18n/create_i18n";
import { BriefArticleList } from "./brief_article_list";

const DEC_16: CalendarDate = { year: 2026, month: 12, day: 16 };

const createArticle = (
	articleId: number,
	matchedCategories: readonly string[],
): SummarizedArticle => ({
	articleId,
	source: "mod",
	url: `https://www.mod.go.jp/j/press/news/2026/12/${articleId}.html`,
	title: `記事${articleId}`,
	publishedAt: new Date("2026-12-16T00:00:00Z"),
	summaryText: `要約${articleId}`,
	matchedCategories,
	mentionsPrice: false,
	mentionsIsrael: false,
	summarizedAt: new Date("2026-12-16T01:00:00Z"),
	translations: {},
});

const CATEGORIZED = createArticle(1, ["standoff_missile"]);
const UNCATEGORIZED_A = createArticle(2, []);
const UNCATEGORIZED_B = createArticle(3, []);

const renderList = (articles: readonly SummarizedArticle[]) =>
	render(
		<I18nextProvider i18n={createI18n()}>
			<BriefArticleList
				brief={buildDailyBrief(DEC_16, { articles, overview: null })}
			/>
		</I18nextProvider>,
	);

const articleTitles = () =>
	screen
		.getAllByRole("heading", { level: 3 })
		.map((heading) => heading.textContent);

describe("BriefArticleList", () => {
	test("記事が1件もない日は、記事がないことだけを表示する", () => {
		renderList([]);

		expect(screen.getByText("この日の記事はありません")).toBeDefined();
		expect(screen.queryByRole("heading")).toBeNull();
	});

	test("分類ありの記事だけの日は、記事を並べ、その他を出さない", () => {
		renderList([CATEGORIZED]);

		expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("記事");
		expect(articleTitles()).toEqual(["記事1"]);
		expect(screen.queryByText(/その他/)).toBeNull();
	});

	test("分類なしの記事は、件数の付いたその他の中に、閉じた状態で入れる", () => {
		renderList([UNCATEGORIZED_A, CATEGORIZED, UNCATEGORIZED_B]);

		const summary = screen.getByText("その他（2件）");
		const details = summary.closest("details");
		expect(details?.open).toBe(false);
		expect(articleTitles()).toEqual(["記事1", "記事2", "記事3"]);
	});

	test("分類なしの記事だけの日は、分類に当てはまる記事がないことと、その他を表示する", () => {
		renderList([UNCATEGORIZED_A]);

		expect(screen.getByText("分類に当てはまる記事はありません")).toBeDefined();
		expect(screen.getByText("その他（1件）")).toBeDefined();
	});
});
