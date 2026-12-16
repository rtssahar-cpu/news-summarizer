/** 記事の日時は、日本の記事を扱うため、どの言語でも日本時間で表示する */
const ARTICLE_TIME_ZONE = "Asia/Tokyo";

/**
 * 記事の公開日時（日本語なら "2026/12/16 9:30"）。API は UTC で返すため、ここで日本時間に変換する。
 * 形式は言語に合わせて Intl.DateTimeFormat が決める
 */
export const formatPublishedAt = (
	publishedAt: Date,
	language: string,
): string =>
	new Intl.DateTimeFormat(language, {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: ARTICLE_TIME_ZONE,
	}).format(publishedAt);
