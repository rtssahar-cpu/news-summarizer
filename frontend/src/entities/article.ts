/**
 * 分類のキー（例: "standoff_missile"）。
 * バックエンドで分類が増えても画面が壊れないよう、決まったキーの型にはせず文字列のまま扱う。
 * 表示名への変換は翻訳の辞書で行う（知らないキーはそのまま表示する）
 */
export type CategoryKey = string;

/** 要約済みの記事1件（`GET /articles` の記事1件分に対応する） */
export type SummarizedArticle = {
	readonly articleId: number;
	/** 記事の取得元のキー（例: "mod"）。表示名は翻訳の辞書で決める */
	readonly source: string;
	readonly url: string;
	readonly title: string;
	readonly publishedAt: Date;
	readonly summaryText: string;
	readonly matchedCategories: readonly CategoryKey[];
	readonly mentionsPrice: boolean;
	readonly mentionsIsrael: boolean;
	readonly summarizedAt: Date;
};

/** 分類が1つ以上ある記事か（ブリーフの本体に載せる記事か） */
export const hasMatchedCategory = (article: SummarizedArticle): boolean =>
	article.matchedCategories.length > 0;
