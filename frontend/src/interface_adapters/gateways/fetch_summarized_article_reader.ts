import type { SummarizedArticle } from "../../entities/article";
import {
	type CalendarDate,
	formatCalendarDate,
} from "../../entities/calendar_date";
import {
	ArticleApiUnavailableError,
	InvalidArticleApiResponseError,
	UnexpectedArticleApiStatusError,
} from "../../use_cases/errors";
import type { SummarizedArticleReader } from "../../use_cases/summarized_article_reader";
import { parseArticleListResponse } from "./article_api_response";

/**
 * HTTP の GET を行う関数。本番ではブラウザの `fetch` を、テストでは偽の実装を注入する。
 * `window.fetch` をそのまま渡すと this が外れて失敗するため、`(url) => fetch(url)` の形で渡す
 */
export type HttpGet = (url: string) => Promise<Response>;

// 時間をおけば直る見込みがある状態（ゲートウェイの障害・メンテナンス中・タイムアウト）
const TEMPORARILY_UNAVAILABLE_STATUSES: ReadonlySet<number> = new Set([
	502, 503, 504,
]);

const requestArticles = async (
	httpGet: HttpGet,
	url: string,
): Promise<Response> => {
	const response = await httpGet(url).catch((error: unknown) => {
		throw new ArticleApiUnavailableError(undefined, { cause: error });
	});
	if (TEMPORARILY_UNAVAILABLE_STATUSES.has(response.status)) {
		throw new ArticleApiUnavailableError(response.status);
	}
	if (!response.ok) {
		throw new UnexpectedArticleApiStatusError(response.status);
	}
	return response;
};

// JSON として読めないのは応答の形の不正。本文の受信中の通信の失敗は一時的な障害として扱う
const readJsonBody = (response: Response): Promise<unknown> =>
	response.json().catch((error: unknown) => {
		throw error instanceof SyntaxError
			? new InvalidArticleApiResponseError("JSONとして読めません", {
					cause: error,
				})
			: new ArticleApiUnavailableError(undefined, { cause: error });
	});

/** `GET {apiBaseUrl}/articles?date=YYYY-MM-DD` で記事を読み出すポートの実装 */
export const createFetchSummarizedArticleReader = (
	httpGet: HttpGet,
	apiBaseUrl: string,
): SummarizedArticleReader => ({
	readSummarizedArticles: async (
		date: CalendarDate,
	): Promise<readonly SummarizedArticle[]> => {
		const requestedDate = formatCalendarDate(date);
		const query = new URLSearchParams({ date: requestedDate });
		const response = await requestArticles(
			httpGet,
			`${apiBaseUrl}/articles?${query}`,
		);
		const parsed = parseArticleListResponse(await readJsonBody(response));
		if (parsed.date !== requestedDate) {
			throw new InvalidArticleApiResponseError(
				`${requestedDate} を頼んだが ${parsed.date} の応答が返りました`,
			);
		}
		return parsed.articles;
	},
});
