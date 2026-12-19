import { describe, expect, test, vi } from "vitest";
import {
	BriefChatUnavailableError,
	InvalidBriefChatResponseError,
} from "../../use_cases/errors";
import { readBriefChatAnswer } from "./brief_chat_event_stream";

// バックエンドの _format_sse_event（brief_chat_controller.py）と同じ形
const sseEvent = (event: string, data: unknown): string =>
	`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

const DONE = sseEvent("done", {});

const toBody = (chunks: readonly Uint8Array<ArrayBuffer>[]) =>
	new ReadableStream<BufferSource>({
		start: (controller) => {
			for (const chunk of chunks) {
				controller.enqueue(chunk);
			}
			controller.close();
		},
	});

const encode = (text: string) => new TextEncoder().encode(text);

/** 届いた文字と、最後に投げられたエラー（なければ undefined）を集める */
const collect = async (body: ReadableStream<BufferSource>) => {
	const pieces: string[] = [];
	try {
		for await (const piece of readBriefChatAnswer(body)) {
			pieces.push(piece);
		}
	} catch (error) {
		return { pieces, error };
	}
	return { pieces, error: undefined };
};

const collectText = (text: string) => collect(toBody([encode(text)]));

describe("readBriefChatAnswer", () => {
	test("delta の文字を順に返し、done で終わる（改行も保つ）", async () => {
		const result = await collectText(
			sseEvent("delta", { text: "要点は\n" }) +
				sseEvent("delta", { text: "2つです" }) +
				DONE,
		);

		expect(result).toEqual({
			pieces: ["要点は\n", "2つです"],
			error: undefined,
		});
	});

	test("文字やイベントの途中で分かれて届いても、元どおりに読む", async () => {
		const bytes = encode(sseEvent("delta", { text: "防衛🚀" }) + DONE);
		const oneByteChunks = Array.from(bytes, (byte) => Uint8Array.of(byte));

		const result = await collect(toBody(oneByteChunks));

		expect(result).toEqual({ pieces: ["防衛🚀"], error: undefined });
	});

	test("error が届いたら、それまでの文字を返したあとで失敗にする", async () => {
		const { pieces, error } = await collectText(
			sseEvent("delta", { text: "途中" }) +
				sseEvent("error", { detail: "混み合っています" }),
		);

		expect(pieces).toEqual(["途中"]);
		expect(error).toBeInstanceOf(BriefChatUnavailableError);
		expect(String(error)).toContain("混み合っています");
	});

	test("done がないまま終わったら失敗にする", async () => {
		const { pieces, error } = await collectText(
			sseEvent("delta", { text: "途中" }),
		);

		expect(pieces).toEqual(["途中"]);
		expect(error).toBeInstanceOf(BriefChatUnavailableError);
	});

	test("受信中に通信が切れたら、元のエラーを cause に持つ失敗にする", async () => {
		const networkError = new TypeError("network error");
		const body = new ReadableStream<BufferSource>({
			pull: (controller) => controller.error(networkError),
		});

		const { error } = await collect(body);

		expect(error).toBeInstanceOf(BriefChatUnavailableError);
		expect(error).toHaveProperty("cause", networkError);
	});

	test.each([
		["JSONでない", "event: delta\ndata: {\n\n"],
		["text がない", sseEvent("delta", { body: "要点" })],
		["detail がない", sseEvent("error", {})],
	])("data が%sなら、応答の形の不正にする", async (_, text) => {
		const { error } = await collectText(text);

		expect(error).toBeInstanceOf(InvalidBriefChatResponseError);
	});

	test("知らない種類のイベントは読み飛ばす", async () => {
		const result = await collectText(sseEvent("ping", {}) + DONE);

		expect(result).toEqual({ pieces: [], error: undefined });
	});

	test("読むのを途中でやめたら、応答の受信も終わらせる", async () => {
		const cancel = vi.fn<() => void>();
		const body = new ReadableStream<BufferSource>({
			start: (controller) =>
				controller.enqueue(encode(sseEvent("delta", { text: "途中" }))),
			cancel,
		});

		for await (const _ of readBriefChatAnswer(body)) {
			break;
		}

		await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce());
	});
});
