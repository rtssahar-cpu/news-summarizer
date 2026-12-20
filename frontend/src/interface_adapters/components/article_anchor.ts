/** 記事の要約（ArticleCard）の要素の id。要点のリンクの移動先になる */
export const toArticleElementId = (articleId: number): string =>
	`article-${articleId}`;

/**
 * 記事が折りたたみ（「その他」）の中にあれば開く。閉じたままでは移動先が表示されないため、リンクで移動する前に呼ぶ。
 * 折りたたみの開閉は details 自身が持つ（利用者の操作でも開閉するため）
 */
export const revealArticle = (articleId: number): void => {
	const details = document
		.getElementById(toArticleElementId(articleId))
		?.closest("details");
	if (details) {
		details.open = true;
	}
};
