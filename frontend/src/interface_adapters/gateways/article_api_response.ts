import { z } from "zod";
import type { ArticleText, SummarizedArticle } from "../../entities/article";
import type {
	DailyOverview,
	OverviewItem,
} from "../../entities/daily_overview";
import { InvalidArticleApiResponseError } from "../../use_cases/errors";

// 日時は時差つき（"Z" または "+09:00"）だけを受け付ける。時差のない日時は解釈が環境で変わるため不正とする
const offsetDateTimeSchema = z.iso
	.datetime({ offset: true })
	.transform((text) => new Date(text));

// バックエンドの `ArticleTranslationResponse`（article_schemas.py）に対応する
const articleTranslationSchema = z
	.object({ title: z.string(), summary_text: z.string() })
	.transform(
		(translation): ArticleText => ({
			title: translation.title,
			summaryText: translation.summary_text,
		}),
	);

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
		// まだ訳がない記事は {} になる。画面が対応していない言語の訳は読み捨てる
		translations: z.object({
			en: articleTranslationSchema.optional(),
			he: articleTranslationSchema.optional(),
		}),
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
			translations: article.translations,
		}),
	);

// バックエンドの `LocalizedTextResponse` に対応する。3言語とも必ずある
const localizedTextSchema = z.object({
	ja: z.string(),
	en: z.string(),
	he: z.string(),
});

// バックエンドの `OverviewItemResponse` に対応する
const overviewItemSchema = z
	.object({
		article_ids: z.array(z.number().int()),
		headline: localizedTextSchema,
		detail: localizedTextSchema,
	})
	.transform(
		(item): OverviewItem => ({
			articleIds: item.article_ids,
			headline: item.headline,
			detail: item.detail,
		}),
	);

// バックエンドの `DailyOverviewResponse` に対応する
const dailyOverviewSchema = z.object({
	conclusion: localizedTextSchema,
	items: z.array(overviewItemSchema),
});

// バックエンドの `SummarizedArticleListResponse` に対応する
const articleListResponseSchema = z.object({
	date: z.iso.date(),
	// 要点がない日は null。項目ごとないのは、応答の形の不正とする
	overview: dailyOverviewSchema.nullable(),
	articles: z.array(summarizedArticleSchema),
});

/** `GET /api/articles` の応答。`date` は "YYYY-MM-DD"（頼んだ日との照合は呼び出し側で行う） */
export type ArticleListResponse = {
	readonly date: string;
	readonly overview: DailyOverview | null;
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
