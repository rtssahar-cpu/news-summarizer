import type { Language } from "./language";

/** 画面の言語すべてで用意された文。記事の訳と違い、欠ける言語はない */
export type LocalizedText = Readonly<Record<Language, string>>;

/** 今日の要点の1項目 */
export type OverviewItem = {
	/** 元にした記事のid（1つ以上。同じ出来事の記事は1項目にまとめられている） */
	readonly articleIds: readonly number[];
	readonly headline: LocalizedText;
	readonly detail: LocalizedText;
};

/** 今日の要点（その日の記事全体の要約）。大きな動きがなかった日は、項目が空で結論だけになる */
export type DailyOverview = {
	readonly conclusion: LocalizedText;
	readonly items: readonly OverviewItem[];
};
