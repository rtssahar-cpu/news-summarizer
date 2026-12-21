import { describe, expect, test, vi } from "vitest";
import type { BriefQuestion } from "../../use_cases/brief_chat_responder";
import {
	BriefChatUnavailableError,
	InvalidBriefChatResponseError,
	SessionExpiredError,
	UnexpectedBriefChatStatusError,
} from "../../use_cases/errors";
import {
	createFetchBriefChatResponder,
	type SendHttpRequest,
} from "./fetch_brief_chat_responder";
import { createLoginRedirectResponse } from "./test_expired_session_response";

const QUESTION: BriefQuestion = {
	date: { year: 2026, month: 12, day: 8 },
	history: [{ question: "要点は？", answer: "2つです" }],
	question: "1つ目は？",
	model: "haiku",
	effort: "medium",
	language: "he",
};

const DELTA = 'event: delta\ndata: {"text": "回答"}\n\n';
const DONE = "event: done\ndata: {}\n\n";

/** 偽の通信で質問し、届いた文字と投げられたエラー（なければ undefined）を集める */
const ask = async (
	send: SendHttpRequest,
	controller = new AbortController(),
	onPiece: () => void = () => undefined,
) => {
	const responder = createFetchBriefChatResponder(send, "/api");
	const pieces: string[] = [];
	try {
		for await (const piece of responder.streamAnswer(
			QUESTION,
			controller.signal,
		)) {
			pieces.push(piece);
			onPiece();
		}
	} catch (error) {
		return { pieces, error };
	}
	return { pieces, error: undefined };
};

describe("createFetchBriefChatResponder", () => {
	test("日付のURLへ質問と履歴を送り、回答を返す", async () => {
		const send = vi.fn<SendHttpRequest>(async () => new Response(DELTA + DONE));
		const controller = new AbortController();

		const result = await ask(send, controller);

		expect(result).toEqual({ pieces: ["回答"], error: undefined });
		const [url, init] = send.mock.calls[0] ?? [];
		expect(url).toBe("/api/briefs/2026-12-08/chat");
		expect(init).toMatchObject({
			method: "POST",
			redirect: "manual",
			headers: { "Content-Type": "application/json" },
		});
		expect(init?.signal).toBe(controller.signal);
		expect(JSON.parse(String(init?.body))).toEqual({
			question: "1つ目は？",
			history: [
				{ role: "user", text: "要点は？" },
				{ role: "assistant", text: "2つです" },
			],
			model: "haiku",
			effort: "medium",
			language: "he",
		});
	});

	test.each([502, 503, 504])("HTTP %i は一時的な障害にする", async (status) => {
		const { error } = await ask(async () => new Response("{}", { status }));

		expect(error).toBeInstanceOf(BriefChatUnavailableError);
		expect(String(error)).toContain(String(status));
	});

	test.each([404, 422, 500])("HTTP %i は不具合にする", async (status) => {
		const { error } = await ask(async () => new Response("{}", { status }));

		expect(error).toBeInstanceOf(UnexpectedBriefChatStatusError);
		expect(error).toHaveProperty("status", status);
	});

	test.each([
		["ログイン画面への転送", createLoginRedirectResponse()],
		["HTTP 401", new Response("", { status: 401 })],
	])("%s はログインの期限切れにする", async (_, response) => {
		const { error } = await ask(async () => response);

		expect(error).toBeInstanceOf(SessionExpiredError);
	});

	test("通信の失敗は、元のエラーを cause に持つ一時的な障害にする", async () => {
		const networkError = new TypeError("Failed to fetch");

		const { error } = await ask(() => Promise.reject(networkError));

		expect(error).toBeInstanceOf(BriefChatUnavailableError);
		expect(error).toHaveProperty("cause", networkError);
	});

	test("本文のない応答は、応答の形の不正にする", async () => {
		const { error } = await ask(async () => new Response(null));

		expect(error).toBeInstanceOf(InvalidBriefChatResponseError);
	});

	test("応答を待つ間に中断したら、エラーを投げずに終わる", async () => {
		const controller = new AbortController();

		const result = await ask(async () => {
			controller.abort();
			throw controller.signal.reason;
		}, controller);

		expect(result).toEqual({ pieces: [], error: undefined });
	});

	test("回答の途中で中断したら、届いた文字だけでエラーを投げずに終わる", async () => {
		const controller = new AbortController();
		// fetch と同じく、中断したら本文の受信をエラーで終わらせる
		const body = new ReadableStream<BufferSource>({
			start: (stream) => {
				stream.enqueue(new TextEncoder().encode(DELTA));
				controller.signal.addEventListener("abort", () =>
					stream.error(controller.signal.reason),
				);
			},
		});

		const result = await ask(
			async () => new Response(body),
			controller,
			() => controller.abort(),
		);

		expect(result).toEqual({ pieces: ["回答"], error: undefined });
	});
});
