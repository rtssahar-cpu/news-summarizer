import {
	hasMatchedCategory,
	type SummarizedArticle,
} from "../entities/article";
import type { CalendarDate } from "../entities/calendar_date";
import type { LocalizedText } from "../entities/daily_overview";
import type {
	SummarizedDay,
	SummarizedDayReader,
} from "./summarized_day_reader";

/** 要点の1項目。元にした記事のidを、その日の記事に置き換えたもの */
export type BriefOverviewItem = {
	readonly headline: LocalizedText;
	readonly detail: LocalizedText;
	readonly articles: readonly SummarizedArticle[];
};

/** ブリーフの一番上に載せる今日の要点 */
export type BriefOverview = {
	readonly conclusion: LocalizedText;
	readonly items: readonly BriefOverviewItem[];
};

/** その日のブリーフ。分類ありの記事を本体に載せ、分類なしの記事は「その他」として分ける */
export type DailyBrief = {
	readonly date: CalendarDate;
	/** 要点がない日は null */
	readonly overview: BriefOverview | null;
	readonly categorizedArticles: readonly SummarizedArticle[];
	readonly uncategorizedArticles: readonly SummarizedArticle[];
};

/** 元にした記事は、要点の項目にあるidの順に並べる。その日の記事にないidは、リンク先がないため除く */
const buildBriefOverview = ({
	articles,
	overview,
}: SummarizedDay): BriefOverview | null =>
	overview && {
		conclusion: overview.conclusion,
		items: overview.items.map(({ articleIds, headline, detail }) => ({
			headline,
			detail,
			articles: articleIds.flatMap(
				(id) => articles.find((article) => article.articleId === id) ?? [],
			),
		})),
	};

/** 記事を分類あり・なしに分け（それぞれ元の並び順を保つ）、要点の項目に元の記事を結び付ける */
export const buildDailyBrief = (
	date: CalendarDate,
	day: SummarizedDay,
): DailyBrief => ({
	date,
	overview: buildBriefOverview(day),
	categorizedArticles: day.articles.filter(hasMatchedCategory),
	uncategorizedArticles: day.articles.filter(
		(article) => !hasMatchedCategory(article),
	),
});

export type LoadDailyBrief = (date: CalendarDate) => Promise<DailyBrief>;

/** ポートの実装を注入して、日付からブリーフを読み込む処理を作る。読み出しのエラーはそのまま投げる */
export const createLoadDailyBrief =
	(reader: SummarizedDayReader): LoadDailyBrief =>
	async (date) =>
		buildDailyBrief(date, await reader.readSummarizedDay(date));
