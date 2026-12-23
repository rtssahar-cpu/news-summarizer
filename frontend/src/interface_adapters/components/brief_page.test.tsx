import { act, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SummarizedArticle } from "../../entities/article";
import { parseCalendarDate } from "../../entities/calendar_date";
import type { AskBriefQuestion } from "../../use_cases/ask_brief_question";
import {
	buildDailyBrief,
	type LoadDailyBrief,
} from "../../use_cases/daily_brief";
import { createI18n } from "../i18n/create_i18n";
import { BriefPage } from "./brief_page";

const TODAY = parseCalendarDate("2026-12-16");

const ARTICLE: SummarizedArticle = {
	articleId: 1,
	source: "mod",
	url: "https://www.mod.go.jp/j/press/news/2026/12/16a.html",
	title: "配備について",
	publishedAt: new Date("2026-12-16T00:00:00Z"),
	summaryText: "概要: 配備の予定を公表した。",
	// 分類なしの記事だけの日も、AIに質問できる
	matchedCategories: [],
	mentionsPrice: false,
	mentionsIsrael: false,
	summarizedAt: new Date("2026-12-16T01:00:00Z"),
	translations: {
		en: { title: "Deployment", summaryText: "Overview: Planned." },
	},
};

const answer: AskBriefQuestion = async function* ({ question }) {
	yield `${question}への回答`;
};

const ask = (question: string, sendButtonName: string) => {
	fireEvent.change(screen.getByRole("textbox"), {
		target: { value: question },
	});
	fireEvent.click(screen.getByRole("button", { name: sendButtonName }));
};

/** URL を決めてから描画する。読み込みはどの日付でも同じ記事（省略時は0件）のブリーフを返す */
const renderPage = (
	url: string,
	articles: readonly SummarizedArticle[] = [],
) => {
	window.history.replaceState(null, "", url);
	const loadDailyBrief = vi.fn<LoadDailyBrief>((date) =>
		Promise.resolve(buildDailyBrief(date, { articles, overview: null })),
	);
	const askBriefQuestion = vi.fn<AskBriefQuestion>(answer);
	render(
		<I18nextProvider i18n={createI18n()}>
			<BriefPage
				loadDailyBrief={loadDailyBrief}
				askBriefQuestion={askBriefQuestion}
				today={TODAY}
			/>
		</I18nextProvider>,
	);
	return { loadDailyBrief, askBriefQuestion };
};

/** jsdom にはない matchMedia を差し替え、PCの幅（最初）とスマホの幅をテストから切り替える */
const stubWideScreen = () => {
	const screenSize = { isWide: true };
	const changes = new EventTarget();
	vi.stubGlobal("matchMedia", () => ({
		get matches() {
			return screenSize.isWide;
		},
		addEventListener: changes.addEventListener.bind(changes),
		removeEventListener: changes.removeEventListener.bind(changes),
	}));
	return {
		narrow: () =>
			act(() => {
				screenSize.isWide = false;
				changes.dispatchEvent(new Event("change"));
			}),
	};
};

beforeEach(() => {
	stubWideScreen();
	// jsdom にはない。幅の計算はブラウザで確認する
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
});

afterEach(() => {
	vi.unstubAllGlobals();
	window.localStorage.clear();
	window.history.replaceState(null, "", "/");
});

describe("BriefPage", () => {
	test("日付の指定がなければ、今日のブリーフを読み込んで表示する", async () => {
		const { loadDailyBrief } = renderPage("/");

		expect(screen.getByRole("heading").textContent).toBe(
			"12月16日(水) 防衛ブリーフ",
		);
		expect(await screen.findByText("この日の記事はありません")).toBeDefined();
		expect(loadDailyBrief).toHaveBeenCalledWith(TODAY);
	});

	test("前日のボタンで URL を書き換え、前日のブリーフを読み込む", async () => {
		const { loadDailyBrief } = renderPage("/?date=2026-12-16");

		fireEvent.click(screen.getByRole("button", { name: "前日" }));

		expect(window.location.search).toBe("?date=2026-12-15");
		expect(screen.getByRole("heading").textContent).toBe(
			"12月15日(火) 防衛ブリーフ",
		);
		expect(await screen.findByText("この日の記事はありません")).toBeDefined();
		expect(loadDailyBrief).toHaveBeenLastCalledWith(
			parseCalendarDate("2026-12-15"),
		);
	});

	test.each(["/?date=2026-02-30", "/?date=2026-12-17"])(
		"%s は不正な日付として伝え、読み込まない",
		(url) => {
			const { loadDailyBrief } = renderPage(url);

			expect(screen.getByRole("alert").textContent).toContain(
				"日付の指定が正しくありません",
			);
			expect(screen.queryByRole("heading")).toBeNull();
			expect(loadDailyBrief).not.toHaveBeenCalled();
		},
	);

	test("言語を切り替えると、記事を読み込み直さず、会話を残したまま文言と記事の訳を変える", async () => {
		const { loadDailyBrief } = renderPage("/", [ARTICLE]);
		fireEvent.change(await screen.findByRole("textbox"), {
			target: { value: "予定は？" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		expect(await screen.findByText("予定は？への回答")).toBeDefined();

		fireEvent.click(screen.getByRole("button", { name: "English" }));

		expect(
			await screen.findByRole("button", { name: "Previous day" }),
		).toBeDefined();
		expect(screen.getByText("Deployment")).toBeDefined();
		expect(screen.queryByText(ARTICLE.title)).toBeNull();
		expect(screen.getByText("予定は？への回答")).toBeDefined();
		expect(loadDailyBrief).toHaveBeenCalledTimes(1);
	});

	test("AIへの質問では、質問したときの画面の言語を送る", async () => {
		const { askBriefQuestion } = renderPage("/", [ARTICLE]);
		await screen.findByRole("textbox");
		ask("F-35?", "送信");
		expect(await screen.findByText("F-35?への回答")).toBeDefined();
		fireEvent.click(screen.getByRole("button", { name: "English" }));
		await screen.findByRole("button", { name: "Send" });
		ask("F-15?", "Send");
		expect(await screen.findByText("F-15?への回答")).toBeDefined();

		expect(
			askBriefQuestion.mock.calls.map(([{ language }]) => language),
		).toEqual(["ja", "en"]);
	});

	test("不正な日付の画面でも、言語を切り替えられる", async () => {
		renderPage("/?date=2026-02-30");

		fireEvent.click(screen.getByRole("button", { name: "English" }));

		expect(
			await screen.findByRole("link", { name: "Go to today's brief" }),
		).toBeDefined();
	});

	test("不正な日付のときは、今日のブリーフへのリンクで今日へ移動する", async () => {
		renderPage("/?date=2026-02-30");

		fireEvent.click(screen.getByRole("link", { name: "今日のブリーフへ" }));

		expect(window.location.search).toBe("?date=2026-12-16");
		expect(screen.getByRole("heading").textContent).toBe(
			"12月16日(水) 防衛ブリーフ",
		);
		expect(await screen.findByText("この日の記事はありません")).toBeDefined();
	});

	test("記事が0件の日は、対話欄も開くボタンも出さない", async () => {
		renderPage("/");
		// 読み込み中は列の場所を空けておく
		expect(screen.getByRole("separator")).toBeDefined();
		await screen.findByText("この日の記事はありません");

		expect(screen.queryByRole("separator")).toBeNull();
		expect(
			screen.queryByRole("button", { name: /AIに質問|閉じる/ }),
		).toBeNull();
	});

	test("記事が0件の日から日付を移動しても、読み込み中に対話欄の列を出さない", async () => {
		renderPage("/");
		await screen.findByText("この日の記事はありません");

		fireEvent.click(screen.getByRole("button", { name: "前日" }));

		expect(screen.getByText("読み込み中…")).toBeDefined();
		expect(screen.queryByRole("separator")).toBeNull();
		expect(await screen.findByText("この日の記事はありません")).toBeDefined();
	});

	test("記事がある日から日付を移動したら、読み込み中も対話欄の列を残す", async () => {
		renderPage("/", [ARTICLE]);
		await screen.findByRole("textbox");

		fireEvent.click(screen.getByRole("button", { name: "前日" }));

		expect(screen.getByText("読み込み中…")).toBeDefined();
		expect(screen.getByRole("separator")).toBeDefined();
		expect(await screen.findByRole("textbox")).toBeDefined();
	});

	test("PCの幅で質問した会話は、スマホの幅に変わっても残る", async () => {
		const { narrow } = stubWideScreen();
		renderPage("/", [ARTICLE]);
		fireEvent.change(await screen.findByRole("textbox"), {
			target: { value: "要点" },
		});
		fireEvent.click(screen.getByRole("button", { name: "送信" }));
		await screen.findByText("要点への回答");
		narrow();

		expect(screen.queryByRole("separator")).toBeNull();
		expect(screen.getByRole("button", { name: "AIに質問" })).toBeDefined();
		expect(screen.getByText("要点への回答")).toBeDefined();
	});
});
