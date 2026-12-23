import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test } from "vitest";
import type { SummarizedArticle } from "../../entities/article";
import type { Language } from "../../entities/language";
import { createI18n } from "../i18n/create_i18n";
import { ArticleCard } from "./article_card";

const ARTICLE: SummarizedArticle = {
	articleId: 1,
	source: "mod",
	url: "https://www.mod.go.jp/j/press/news/2026/12/16a.html",
	title: "スタンドオフミサイルの配備について",
	// UTC の 12月15日 23:30 は、日本時間の 12月16日 8:30
	publishedAt: new Date("2026-12-15T23:30:00Z"),
	summaryText: "概要: 配備の予定を公表した。",
	matchedCategories: ["standoff_missile", "new_category"],
	mentionsPrice: false,
	mentionsIsrael: false,
	summarizedAt: new Date("2026-12-16T00:00:00Z"),
	translations: {
		en: { title: "Deployment plan", summaryText: "Overview: Planned." },
		he: { title: "טילים", summaryText: "סקירה: תוכנית." },
	},
};

const renderCard = (article: SummarizedArticle, language: Language = "ja") =>
	render(
		<I18nextProvider i18n={createI18n(language)}>
			<ArticleCard article={article} />
		</I18nextProvider>,
	);

describe("ArticleCard", () => {
	test("タイトル・要約・ソースの表示名を表示する", () => {
		renderCard(ARTICLE);

		expect(screen.getByRole("heading", { name: ARTICLE.title })).toBeDefined();
		expect(screen.getByText("配備の予定を公表した。")).toBeDefined();
		expect(screen.getByText("防衛省")).toBeDefined();
	});

	test.each([
		["ja", "ltr", ARTICLE.title, "配備の予定を公表した。"],
		["en", "ltr", "Deployment plan", "Planned."],
		["he", "rtl", "טילים", "תוכנית."],
	] as const)(
		"画面の言語が %s なら、タイトルと要約をその言語・向き（%s）で表示する",
		(language, direction, title, summaryContent) => {
			renderCard(ARTICLE, language);

			for (const text of [title, summaryContent]) {
				const element = screen.getByText(text).closest<HTMLElement>("[lang]");
				expect(element?.lang).toBe(language);
				expect(element?.dir).toBe(direction);
			}
		},
	);

	test("訳がない記事は、ヘブライ語の画面でも日本語・左から右の文として表示する", () => {
		renderCard({ ...ARTICLE, translations: {} }, "he");

		for (const text of [ARTICLE.title, "配備の予定を公表した。"]) {
			const element = screen.getByText(text).closest<HTMLElement>("[lang]");
			expect(element?.lang).toBe("ja");
			expect(element?.dir).toBe("ltr");
		}
	});

	test("分類を表示名で並べ、辞書にない分類はキーのまま表示する", () => {
		renderCard(ARTICLE);

		const categoryItems = screen
			.getAllByRole("listitem")
			.map((item) => item.textContent);
		expect(categoryItems).toEqual(["スタンドオフミサイル", "new_category"]);
	});

	test("分類のない記事では、分類の一覧を出さない", () => {
		renderCard({ ...ARTICLE, matchedCategories: [] });

		expect(screen.queryByRole("list", { name: "分類" })).toBeNull();
	});

	test("公開日時を日本時間で表示する", () => {
		renderCard(ARTICLE);

		const time = screen.getByText("2026/12/16 8:30");
		expect(time.getAttribute("datetime")).toBe("2026-12-15T23:30:00.000Z");
	});

	test("元記事へのリンクを別のタブで開く", () => {
		renderCard(ARTICLE);

		const link = screen.getByRole("link", { name: "元記事を開く" });
		expect(link.getAttribute("href")).toBe(ARTICLE.url);
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toBe("noopener noreferrer");
	});
});
