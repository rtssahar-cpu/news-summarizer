import {
	type EventSourceMessage,
	EventSourceParserStream,
} from "eventsource-parser/stream";
import { z } from "zod";
import {
	BriefChatUnavailableError,
	InvalidBriefChatResponseError,
} from "../../use_cases/errors";

// イベントの data の形。バックエンドの brief_chat_controller.py に対応する
const deltaDataSchema = z.object({ text: z.string() });
const errorDataSchema = z.object({ detail: z.string() });

const parseJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch (error) {
		throw new InvalidBriefChatResponseError("JSONとして読めません", {
			cause: error,
		});
	}
};

const parseEventData = <Data>(schema: z.ZodType<Data>, text: string): Data => {
	const result = schema.safeParse(parseJson(text));
	if (!result.success) {
		throw new InvalidBriefChatResponseError(z.prettifyError(result.error), {
			cause: result.error,
		});
	}
	return result.data;
};

/** 応答の本文をSSEのイベントに分ける。途中で読むのをやめたら、通信も終わらせる */
async function* readEvents(
	body: ReadableStream<BufferSource>,
): AsyncGenerator<EventSourceMessage> {
	const reader = body
		.pipeThrough(new TextDecoderStream())
		.pipeThrough(new EventSourceParserStream())
		.getReader();
	const readNext = () =>
		reader.read().catch((error: unknown) => {
			throw new BriefChatUnavailableError("回答の途中で通信が切れました", {
				cause: error,
			});
		});
	try {
		for (let next = await readNext(); !next.done; next = await readNext()) {
			yield next.value;
		}
	} finally {
		// 通信が切れたあとの cancel は同じ理由で失敗するだけのため、無視する
		await reader.cancel().catch(() => undefined);
	}
}

/**
 * 対話のAPIの応答（SSE）から、回答の文字を届いた順に取り出す。`done` が届いたら終わる。
 * `error` が届いたとき・`done` がないまま切れたときは BriefChatUnavailableError、
 * イベントの形が不正なら InvalidBriefChatResponseError を投げる。知らない種類のイベントは読み飛ばす
 */
export async function* readBriefChatAnswer(
	body: ReadableStream<BufferSource>,
): AsyncGenerator<string> {
	for await (const { event, data } of readEvents(body)) {
		if (event === "done") {
			return;
		}
		if (event === "error") {
			throw new BriefChatUnavailableError(
				parseEventData(errorDataSchema, data).detail,
			);
		}
		if (event === "delta") {
			yield parseEventData(deltaDataSchema, data).text;
		}
	}
	throw new BriefChatUnavailableError("回答が最後まで届きませんでした");
}
