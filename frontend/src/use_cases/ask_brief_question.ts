import type {
	BriefChatResponder,
	BriefQuestion,
	ChatExchange,
} from "./brief_chat_responder";
import { InvalidBriefQuestionError } from "./errors";

// 対話のAPIの上限（バックエンドの brief_chat_schemas.py）。超えると 422 になるため、送る前に収める
export const MAX_QUESTION_LENGTH = 1_000;
/** 質問と回答の組の数（APIの上限は発言20件） */
export const MAX_HISTORY_EXCHANGES = 10;
export const MAX_HISTORY_TEXT_LENGTH = 10_000;

/** 文字数。絵文字なども1文字と数えるバックエンド（Python）に合わせる（`length` は2と数える） */
export const countCharacters = (text: string): number => [...text].length;

const truncate = (text: string, maxLength: number): string =>
	[...text].slice(0, maxLength).join("");

const normalizeQuestion = (text: string): string => {
	const question = text.trim();
	if (question === "") {
		throw new InvalidBriefQuestionError("質問が空です");
	}
	if (countCharacters(question) > MAX_QUESTION_LENGTH) {
		throw new InvalidBriefQuestionError(
			`質問は${MAX_QUESTION_LENGTH}文字以内にしてください`,
		);
	}
	return question;
};

/** 新しい組だけを残し、長すぎる回答は先頭だけにする。空の回答はAPIが受け付けないため、組ごと外す */
const fitHistory = (
	history: readonly ChatExchange[],
): readonly ChatExchange[] =>
	history
		.filter(({ answer }) => answer.trim() !== "")
		.slice(-MAX_HISTORY_EXCHANGES)
		.map(({ question, answer }) => ({
			question,
			answer: truncate(answer.trim(), MAX_HISTORY_TEXT_LENGTH),
		}));

export type AskBriefQuestion = BriefChatResponder["streamAnswer"];

/**
 * ポートの実装を注入して、質問と履歴をAPIの上限に収めてからAIに質問する処理を作る。
 * 質問が空・長すぎるときは、送らずに InvalidBriefQuestionError を投げる（質問は黙って削らない）
 */
export const createAskBriefQuestion =
	(responder: BriefChatResponder): AskBriefQuestion =>
	(briefQuestion: BriefQuestion, signal: AbortSignal) =>
		responder.streamAnswer(
			{
				...briefQuestion,
				question: normalizeQuestion(briefQuestion.question),
				history: fitHistory(briefQuestion.history),
			},
			signal,
		);
