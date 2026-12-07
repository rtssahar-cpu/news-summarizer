import { describe, expect, test } from "vitest";
import {
	ExternalServiceError,
	InternalError,
} from "../entities/application_error";
import {
	ArticleApiUnavailableError,
	InvalidArticleApiResponseError,
	UnexpectedArticleApiStatusError,
} from "./errors";

describe("ArticleApiUnavailableError", () => {
	test("外部が原因（ExternalServiceError）に分類される", () => {
		const error = new ArticleApiUnavailableError(503);
		expect(error).toBeInstanceOf(ExternalServiceError);
		expect(error).not.toBeInstanceOf(InternalError);
		expect(error.name).toBe("ArticleApiUnavailableError");
	});

	test("HTTP の状態があればメッセージと status に含める", () => {
		const error = new ArticleApiUnavailableError(503);
		expect(error.status).toBe(503);
		expect(error.message).toContain("503");
	});

	test("通信の失敗では status が undefined で、元のエラーを cause に持つ", () => {
		const networkError = new TypeError("Failed to fetch");
		const error = new ArticleApiUnavailableError(undefined, {
			cause: networkError,
		});
		expect(error.status).toBeUndefined();
		expect(error.cause).toBe(networkError);
	});
});

describe("UnexpectedArticleApiStatusError", () => {
	test("自分が原因（InternalError）に分類され、status を持つ", () => {
		const error = new UnexpectedArticleApiStatusError(422);
		expect(error).toBeInstanceOf(InternalError);
		expect(error).not.toBeInstanceOf(ExternalServiceError);
		expect(error.name).toBe("UnexpectedArticleApiStatusError");
		expect(error.status).toBe(422);
		expect(error.message).toContain("422");
	});
});

describe("InvalidArticleApiResponseError", () => {
	test("自分が原因（InternalError）に分類され、詳細と cause を持つ", () => {
		const parseError = new Error("項目の不足");
		const error = new InvalidArticleApiResponseError("date が違う", {
			cause: parseError,
		});
		expect(error).toBeInstanceOf(InternalError);
		expect(error.name).toBe("InvalidArticleApiResponseError");
		expect(error.message).toContain("date が違う");
		expect(error.cause).toBe(parseError);
	});
});
