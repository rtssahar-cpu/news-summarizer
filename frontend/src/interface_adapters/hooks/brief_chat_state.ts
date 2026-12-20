import type { ApplicationError } from "../../entities/application_error";
import type {
	BriefQuestion,
	ChatExchange,
} from "../../use_cases/brief_chat_responder";

/** 利用者が送った内容。再送では同じ内容をそのまま送る */
export type ChatQuestion = Pick<
	BriefQuestion,
	"question" | "model" | "effort" | "language"
>;

type AnswerProgress =
	| { readonly status: "answering" | "completed" | "stopped" }
	| { readonly status: "failed"; readonly error: ApplicationError };

/** 質問1つと、その回答（届いたところまで） */
export type ChatTurn = ChatQuestion & {
	readonly answer: string;
	readonly progress: AnswerProgress;
};

/** 1つの日付のブリーフについての会話（古い順） */
export type BriefChatState = readonly ChatTurn[];

export type BriefChatAction =
	| { readonly type: "asked"; readonly question: ChatQuestion }
	| { readonly type: "answerReceived"; readonly text: string }
	| { readonly type: "answerEnded"; readonly progress: AnswerProgress }
	| { readonly type: "retried" }
	| { readonly type: "cleared" };

/** 会話の1組から、利用者が送った内容だけを取り出す（再送で、回答や進み具合を含めないため） */
export const toChatQuestion = ({
	question,
	model,
	effort,
	language,
}: ChatQuestion): ChatQuestion => ({ question, model, effort, language });

const startTurn = (question: ChatQuestion): ChatTurn => ({
	...toChatQuestion(question),
	answer: "",
	progress: { status: "answering" },
});

/** 会話の変わり方。回答中の質問は最後の1つだけで、今の状態に合わない操作は無視する */
export const briefChatReducer = (
	state: BriefChatState,
	action: BriefChatAction,
): BriefChatState => {
	if (action.type === "cleared") {
		return [];
	}
	const lastTurn = state.at(-1);
	const lastStatus = lastTurn?.progress.status;
	if (action.type === "asked") {
		return lastStatus === "answering"
			? state
			: [...state, startTurn(action.question)];
	}
	const expectedStatus = action.type === "retried" ? "failed" : "answering";
	if (lastTurn === undefined || lastStatus !== expectedStatus) {
		return state;
	}
	const previousTurns = state.slice(0, -1);
	switch (action.type) {
		case "retried":
			return [...previousTurns, startTurn(lastTurn)];
		case "answerReceived":
			return [
				...previousTurns,
				{ ...lastTurn, answer: lastTurn.answer + action.text },
			];
		case "answerEnded":
			return [...previousTurns, { ...lastTurn, progress: action.progress }];
	}
};

/** AIに送る履歴。最後まで届いた回答だけを含める（停止・失敗した質問は除く） */
export const toChatHistory = (state: BriefChatState): readonly ChatExchange[] =>
	state
		.filter(({ progress }) => progress.status === "completed")
		.map(({ question, answer }) => ({ question, answer }));
