import type { Language } from "./language";

/**
 * 分類のキー（例: "standoff_missile"）。
 * バックエンドで分類が増えても画面が壊れないよう、決まったキーの型にはせず文字列のまま扱う。
 * 表示名への変換は翻訳の辞書で行う（知らないキーはそのまま表示する）
 */
export type CategoryKey = string;

/** 記事の翻訳がある言語。日本語は原文のため含まない */
export type TranslationLanguage = Exclude<Language, "ja">;

/** 記事のうち、言語ごとに変わる文 */
export type ArticleText = {
	readonly title: string;
	readonly summaryText: string;
};

/** 要約済みの記事1件（`GET /api/articles` の記事1件分に対応する） */
export type SummarizedArticle = ArticleText & {
	readonly articleId: number;
	/** 記事の取得元のキー（例: "mod"）。表示名は翻訳の辞書で決める */
	readonly source: string;
	readonly url: string;
	readonly publishedAt: Date;
	readonly matchedCategories: readonly CategoryKey[];
	readonly mentionsPrice: boolean;
	readonly mentionsIsrael: boolean;
	readonly summarizedAt: Date;
	/** 言語ごとの訳。まだ訳がない言語は項目がない（title・summaryText は常に日本語の原文） */
	readonly translations: Readonly<
		Partial<Record<TranslationLanguage, ArticleText>>
	>;
};

/** 分類が1つ以上ある記事か（ブリーフの本体に載せる記事か） */
export const hasMatchedCategory = (article: SummarizedArticle): boolean =>
	article.matchedCategories.length > 0;

/** 表示する文と、その文が実際に書かれている言語 */
export type LocalizedArticleText = ArticleText & {
	readonly language: Language;
};

/** 指定した言語で表示する文を選ぶ。訳がなければ日本語の原文にする（一覧から外さないため） */
export const selectArticleText = (
	article: SummarizedArticle,
	language: Language,
): LocalizedArticleText => {
	const translation =
		language === "ja" ? undefined : article.translations[language];
	return translation === undefined
		? {
				language: "ja",
				title: article.title,
				summaryText: article.summaryText,
			}
		: { language, ...translation };
};
