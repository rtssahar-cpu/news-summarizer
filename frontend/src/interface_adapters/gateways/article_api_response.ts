import { z } from "zod";
import type { SummarizedArticle } from "../../entities/article";
import { InvalidArticleApiResponseError } from "../../use_cases/errors";

// 日時は時差つき（"Z" または "+09:00"）だけを受け付ける。時差のない日時は解釈が環境で変わるため不正とする
const offsetDateTimeSchema = z.iso
	.datetime({ offset: true })
	.transform((text) => new Date(text));

// バックエンドの `SummarizedArticleResponse`（article_schemas.py）に対応する
const summarizedArticleSchema = z
	.object({
		article_id: z.number().int(),
		source: z.string(),
		// 元記事へのリンク（<a href>）に使うため、javascript: などを防ぐよう http(s) に限る
		url: z.url({ protocol: /^https?$/ }),
		title: z.string(),
		published_at: offsetDateTimeSchema,
		summary_text: z.string(),
		// 画面が知らない分類のキーも受け付ける（entities の CategoryKey と同じ考え方）
		matched_categories: z.array(z.string()),
		mentions_price: z.boolean(),
		mentions_israel: z.boolean(),
		summarized_at: offsetDateTimeSchema,
	})
	.transform(
		(article): SummarizedArticle => ({
			articleId: article.article_id,
			source: article.source,
			url: article.url,
			title: article.title,
			publishedAt: article.published_at,
			summaryText: article.summary_text,
			matchedCategories: article.matched_categories,
			mentionsPrice: article.mentions_price,
			mentionsIsrael: article.mentions_israel,
			summarizedAt: article.summarized_at,
		}),
	);

// バックエンドの `SummarizedArticleListResponse` に対応する
const articleListResponseSchema = z.object({
	date: z.iso.date(),
	articles: z.array(summarizedArticleSchema),
});

/** `GET /articles` の応答。`date` は "YYYY-MM-DD"（頼んだ日との照合は呼び出し側で行う） */
export type ArticleListResponse = {
	readonly date: string;
	readonly articles: readonly SummarizedArticle[];
};

/** 応答のJSONの形を確かめて変換する。形が違えば InvalidArticleApiResponseError */
export const parseArticleListResponse = (
	body: unknown,
): ArticleListResponse => {
	const result = articleListResponseSchema.safeParse(body);
	if (!result.success) {
		throw new InvalidArticleApiResponseError(z.prettifyError(result.error), {
			cause: result.error,
		});
	}
	return result.data;
};
