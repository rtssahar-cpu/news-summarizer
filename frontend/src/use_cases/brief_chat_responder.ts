import type { CalendarDate } from "../entities/calendar_date";
import type { Language } from "../entities/language";

/** 回答に使うAIのモデル（右ほど高性能で、料金が高い） */
export type ChatModel = "haiku" | "sonnet" | "opus";

/** AIが回答の前に考える量（右ほどよく考えるが、待ち時間が長く、料金が高い） */
export type ThinkingEffort = "low" | "medium" | "high";

/** 質問と、最後まで届いた回答の組。回答に失敗した質問は履歴に含めないため、必ず組で持つ */
export type ChatExchange = {
	readonly question: string;
	readonly answer: string;
};

export type BriefQuestion = {
	/** どの日のブリーフについての質問か */
	readonly date: CalendarDate;
	/** これまでのやり取り（古い順）。今回の質問は含まない */
	readonly history: readonly ChatExchange[];
	readonly question: string;
	readonly model: ChatModel;
	readonly effort: ThinkingEffort;
	/** 質問したときの画面の言語。回答は質問と同じ言語で返り、質問の言語が分からないときだけこの言語になる */
	readonly language: Language;
};

/**
 * ブリーフについての質問にAIで答えるポート。実装は interface_adapters の gateway が持つ。
 * 回答は生成された順に少しずつ返り、すべてつなげると全文になる。
 * 失敗したときは ApplicationError の分類（ExternalServiceError・InternalError）のエラーを投げる
 * （回答の途中でも投げることがある）。
 * signal で中断したときはエラーを投げずに終わるため、最後まで届いたかは呼び出し側が signal.aborted で見分ける
 */
export interface BriefChatResponder {
	readonly streamAnswer: (
		question: BriefQuestion,
		signal: AbortSignal,
	) => AsyncIterable<string>;
}
