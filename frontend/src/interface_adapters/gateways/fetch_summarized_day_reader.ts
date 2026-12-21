import {
	type CalendarDate,
	formatCalendarDate,
} from "../../entities/calendar_date";
import {
	ArticleApiUnavailableError,
	InvalidArticleApiResponseError,
	SessionExpiredError,
	UnexpectedArticleApiStatusError,
} from "../../use_cases/errors";
import type {
	SummarizedDay,
	SummarizedDayReader,
} from "../../use_cases/summarized_day_reader";
import { parseArticleListResponse } from "./article_api_response";
import {
	DO_NOT_FOLLOW_REDIRECT,
	isSessionExpired,
	isTemporarilyUnavailable,
} from "./http_status";

/**
 * HTTP の GET を行う関数。本番ではブラウザの `fetch` を、テストでは偽の実装を注入する。
 * `window.fetch` をそのまま渡すと this が外れて失敗するため、`(url, init) => fetch(url, init)` の形で渡す
 */
export type HttpGet = (url: string, init: RequestInit) => Promise<Response>;

const requestArticles = async (
	httpGet: HttpGet,
	url: string,
): Promise<Response> => {
	const response = await httpGet(url, DO_NOT_FOLLOW_REDIRECT).catch(
		(error: unknown) => {
			throw new ArticleApiUnavailableError(undefined, { cause: error });
		},
	);
	if (isSessionExpired(response)) {
		throw new SessionExpiredError();
	}
	if (isTemporarilyUnavailable(response.status)) {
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

/** `GET {apiBaseUrl}/articles?date=YYYY-MM-DD` で記事と今日の要点を読み出すポートの実装 */
export const createFetchSummarizedDayReader = (
	httpGet: HttpGet,
	apiBaseUrl: string,
): SummarizedDayReader => ({
	readSummarizedDay: async (date: CalendarDate): Promise<SummarizedDay> => {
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
		return { articles: parsed.articles, overview: parsed.overview };
	},
});
