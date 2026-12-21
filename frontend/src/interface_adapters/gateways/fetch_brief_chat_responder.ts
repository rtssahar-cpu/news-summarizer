import { formatCalendarDate } from "../../entities/calendar_date";
import type {
	BriefChatResponder,
	BriefQuestion,
} from "../../use_cases/brief_chat_responder";
import {
	BriefChatUnavailableError,
	InvalidBriefChatResponseError,
	SessionExpiredError,
	UnexpectedBriefChatStatusError,
} from "../../use_cases/errors";
import { readBriefChatAnswer } from "./brief_chat_event_stream";
import {
	DO_NOT_FOLLOW_REDIRECT,
	isSessionExpired,
	isTemporarilyUnavailable,
} from "./http_status";

/** HTTP の通信を行う関数。本番では `(url, init) => fetch(url, init)` を、テストでは偽の実装を注入する */
export type SendHttpRequest = (
	url: string,
	init: RequestInit,
) => Promise<Response>;

// バックエンドの `BriefChatRequest`（brief_chat_schemas.py）に対応する
const toRequestBody = (briefQuestion: BriefQuestion): string =>
	JSON.stringify({
		question: briefQuestion.question,
		history: briefQuestion.history.flatMap(({ question, answer }) => [
			{ role: "user", text: question },
			{ role: "assistant", text: answer },
		]),
		model: briefQuestion.model,
		effort: briefQuestion.effort,
		language: briefQuestion.language,
	});

const requestAnswer = async (
	send: SendHttpRequest,
	url: string,
	init: RequestInit,
): Promise<ReadableStream<BufferSource>> => {
	const response = await send(url, init).catch((error: unknown) => {
		throw new BriefChatUnavailableError("通信できませんでした", {
			cause: error,
		});
	});
	if (isSessionExpired(response)) {
		throw new SessionExpiredError();
	}
	if (isTemporarilyUnavailable(response.status)) {
		throw new BriefChatUnavailableError(`HTTP ${response.status}`);
	}
	if (!response.ok) {
		throw new UnexpectedBriefChatStatusError(response.status);
	}
	if (response.body === null) {
		throw new InvalidBriefChatResponseError("本文がありません");
	}
	return response.body;
};

/** `POST {apiBaseUrl}/briefs/YYYY-MM-DD/chat` でAIに質問するポートの実装 */
export const createFetchBriefChatResponder = (
	send: SendHttpRequest,
	apiBaseUrl: string,
): BriefChatResponder => ({
	streamAnswer: async function* (briefQuestion, signal) {
		const date = formatCalendarDate(briefQuestion.date);
		try {
			const body = await requestAnswer(
				send,
				`${apiBaseUrl}/briefs/${date}/chat`,
				{
					...DO_NOT_FOLLOW_REDIRECT,
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: toRequestBody(briefQuestion),
					signal,
				},
			);
			yield* readBriefChatAnswer(body);
		} catch (error) {
			// 中断すると通信はエラーで終わるが、失敗ではないため投げない（ポートの約束）
			if (!signal.aborted) {
				throw error;
			}
		}
	},
});
