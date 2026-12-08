import { describe, expect, test } from "vitest";
import type { CalendarDate } from "../../entities/calendar_date";
import {
	ArticleApiUnavailableError,
	InvalidArticleApiResponseError,
	UnexpectedArticleApiStatusError,
} from "../../use_cases/errors";
import {
	createFetchSummarizedArticleReader,
	type HttpGet,
} from "./fetch_summarized_article_reader";
import validResponse from "./fixtures/article_list_response.json";

const REQUESTED_DATE: CalendarDate = { year: 2026, month: 11, day: 18 };

const respondWith =
	(body: string, status = 200): HttpGet =>
	async () =>
		new Response(body, { status });

const readWith = (httpGet: HttpGet) =>
	createFetchSummarizedArticleReader(httpGet, "/api").readSummarizedArticles(
		REQUESTED_DATE,
	);

describe("createFetchSummarizedArticleReader", () => {
	test("日付をクエリにして GET し、記事を返す", async () => {
		const requestedUrls: string[] = [];
		const httpGet: HttpGet = async (url) => {
			requestedUrls.push(url);
			return new Response(JSON.stringify(validResponse));
		};
		const articles = await readWith(httpGet);
		expect(requestedUrls).toEqual(["/api/articles?date=2026-11-18"]);
		expect(articles.map((a) => a.articleId)).toEqual([1, 2]);
	});

	test.each([502, 503, 504])(
		"HTTP %i は一時的に使えないエラー",
		async (status) => {
			const promise = readWith(respondWith("", status));
			await expect(promise).rejects.toThrow(ArticleApiUnavailableError);
			await expect(promise).rejects.toMatchObject({ status });
		},
	);

	test.each([500, 404, 422])(
		"HTTP %i は想定外の状態のエラー",
		async (status) => {
			const promise = readWith(respondWith("{}", status));
			await expect(promise).rejects.toThrow(UnexpectedArticleApiStatusError);
			await expect(promise).rejects.toMatchObject({ status });
		},
	);

	test("通信の失敗は一時的に使えないエラーにし、元のエラーを cause に持つ", async () => {
		const networkError = new TypeError("Failed to fetch");
		const promise = readWith(() => Promise.reject(networkError));
		await expect(promise).rejects.toThrow(ArticleApiUnavailableError);
		await expect(promise).rejects.toMatchObject({
			status: undefined,
			cause: networkError,
		});
	});

	test.each([
		["JSONとして読めない", "<html>Bad Gateway</html>"],
		["応答の形が違う", JSON.stringify({ date: "2026-11-18" })],
		[
			"頼んだ日と違う日の応答",
			JSON.stringify({ ...validResponse, date: "2026-11-17" }),
		],
	])("%s なら応答の形の不正のエラー", async (_, body) => {
		await expect(readWith(respondWith(body))).rejects.toThrow(
			InvalidArticleApiResponseError,
		);
	});
});
