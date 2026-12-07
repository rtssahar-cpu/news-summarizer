import {
	hasMatchedCategory,
	type SummarizedArticle,
} from "../entities/article";
import type { CalendarDate } from "../entities/calendar_date";
import type { SummarizedArticleReader } from "./summarized_article_reader";

/** その日のブリーフ。分類ありの記事を本体に載せ、分類なしの記事は「その他」として分ける */
export type DailyBrief = {
	readonly date: CalendarDate;
	readonly categorizedArticles: readonly SummarizedArticle[];
	readonly uncategorizedArticles: readonly SummarizedArticle[];
};

/** 記事を分類あり・なしに分ける（それぞれ元の並び順を保つ） */
export const buildDailyBrief = (
	date: CalendarDate,
	articles: readonly SummarizedArticle[],
): DailyBrief => ({
	date,
	categorizedArticles: articles.filter(hasMatchedCategory),
	uncategorizedArticles: articles.filter(
		(article) => !hasMatchedCategory(article),
	),
});

export type LoadDailyBrief = (date: CalendarDate) => Promise<DailyBrief>;

/** ポートの実装を注入して、日付からブリーフを読み込む処理を作る。読み出しのエラーはそのまま投げる */
export const createLoadDailyBrief =
	(reader: SummarizedArticleReader): LoadDailyBrief =>
	async (date) =>
		buildDailyBrief(date, await reader.readSummarizedArticles(date));
