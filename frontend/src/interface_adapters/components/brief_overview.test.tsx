import { fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test } from "vitest";
import type { SummarizedArticle } from "../../entities/article";
import type { DailyOverview } from "../../entities/daily_overview";
import type { Language } from "../../entities/language";
import { buildDailyBrief } from "../../use_cases/daily_brief";
import { createI18n } from "../i18n/create_i18n";
import { BriefContent } from "./brief_content";

const createArticle = (
	articleId: number,
	overrides: Partial<SummarizedArticle>,
): SummarizedArticle => ({
	articleId,
	source: "mod",
	url: `https://www.mod.go.jp/j/press/news/2026/12/${articleId}.html`,
	title: `記事${articleId}`,
	publishedAt: new Date("2026-12-16T00:00:00Z"),
	summaryText: `要約${articleId}`,
	matchedCategories: [],
	mentionsPrice: false,
	mentionsIsrael: false,
	summarizedAt: new Date("2026-12-16T01:00:00Z"),
	translations: {},
	...overrides,
});

const CATEGORIZED = createArticle(1, {
	matchedCategories: ["standoff_missile"],
	translations: { en: { title: "Article 1", summaryText: "Summary 1" } },
});
const UNCATEGORIZED = createArticle(2, {});

const OVERVIEW: DailyOverview = {
	conclusion: { ja: "結論。", en: "Conclusion.", he: "מסקנה." },
	items: [
		{
			articleIds: [1, 2],
			headline: { ja: "見出し", en: "Headline", he: "כותרת" },
			detail: { ja: "詳細。", en: "Detail.", he: "פירוט." },
		},
	],
};

/** 記事の一覧への移動まで確かめるため、要点と一覧を並べる BriefContent ごと描画する */
const renderBrief = (
	overview: DailyOverview | null,
	language: Language = "ja",
) => {
	const brief = buildDailyBrief(
		{ year: 2026, month: 12, day: 16 },
		{ articles: [CATEGORIZED, UNCATEGORIZED], overview },
	);
	render(
		<I18nextProvider i18n={createI18n(language)}>
			<BriefContent state={{ status: "loaded", brief }} onReload={() => {}} />
		</I18nextProvider>,
	);
};

const findDetails = () => screen.getByText("その他（1件）").closest("details");

describe("BriefOverview", () => {
	test("結論・項目を、記事の一覧より上に表示する", () => {
		renderBrief(OVERVIEW);

		expect(screen.getByText("結論。")).toBeDefined();
		expect(screen.getByText("詳細。")).toBeDefined();
		const headings = screen.getAllByRole("heading").map((h) => h.textContent);
		expect(headings).toEqual(["要点", "見出し", "記事", "記事1", "記事2"]);
	});

	test.each([
		["en", "Key points", "Conclusion.", "Headline", "Detail."],
		["he", "עיקרי הדברים", "מסקנה.", "כותרת", "פירוט."],
	] as const)(
		"画面の言語が %s なら、その言語の文で表示する",
		(language, ...texts) => {
			renderBrief(OVERVIEW, language);

			for (const text of texts) {
				expect(screen.getByText(text)).toBeDefined();
			}
		},
	);

	test("元の記事へのリンクを画面の言語のタイトルで並べ、訳がなければ日本語にする", () => {
		renderBrief(OVERVIEW, "en");

		const list = screen.getByRole("list", { name: "Source articles" });
		const links = within(list).getAllByRole("link");
		expect(links.map((link) => [link.textContent, link.lang])).toEqual([
			["Article 1", "en"],
			["記事2", "ja"],
		]);
	});

	test("リンクは、同じ画面にあるその記事の要約を指す", () => {
		renderBrief(OVERVIEW);

		const href = screen
			.getByRole("link", { name: "記事1" })
			.getAttribute("href");
		const target = document.getElementById(String(href).replace("#", ""));
		expect(target?.textContent).toContain("要約1");
	});

	test("「その他」の中の記事へのリンクを押すと、折りたたみを開く", () => {
		renderBrief(OVERVIEW);

		fireEvent.click(screen.getByRole("link", { name: "記事2" }));
		expect(findDetails()?.open).toBe(true);
	});

	test("「その他」の外の記事へのリンクでは、折りたたみを開かない", () => {
		renderBrief(OVERVIEW);

		fireEvent.click(screen.getByRole("link", { name: "記事1" }));
		expect(findDetails()?.open).toBe(false);
	});

	test("項目が0件の日は、結論だけを表示する", () => {
		renderBrief({ ...OVERVIEW, items: [] });

		expect(screen.getByText("結論。")).toBeDefined();
		expect(screen.queryByRole("heading", { name: "見出し" })).toBeNull();
	});

	test("要点がない日は、要点の欄を出さず、記事の一覧だけを表示する", () => {
		renderBrief(null);

		expect(screen.queryByRole("heading", { name: "要点" })).toBeNull();
		expect(screen.getByRole("heading", { name: "記事1" })).toBeDefined();
	});
});
