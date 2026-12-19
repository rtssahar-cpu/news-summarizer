import { useEffect, useReducer, useRef, useState } from "react";
import { ApplicationError } from "../../entities/application_error";
import type { CalendarDate } from "../../entities/calendar_date";
import type { AskBriefQuestion } from "../../use_cases/ask_brief_question";
import {
	type BriefChatAction,
	type BriefChatState,
	briefChatReducer,
	type ChatQuestion,
	toChatHistory,
} from "./brief_chat_state";

export type UseBriefChatResult = {
	readonly turns: BriefChatState;
	/** AIに質問する。回答中は何もしない */
	readonly ask: (question: ChatQuestion) => void;
	/** 回答を途中で止める。届いた分は会話に残す。回答中でなければ何もしない */
	readonly stop: () => void;
	/** 最後の質問が失敗したとき、同じ内容で送り直す。失敗していなければ何もしない */
	readonly retry: () => void;
};

/** 回答を届いた順に知らせる。中断したあとは何も知らせない。ApplicationError 以外（不具合）は投げる */
const receiveAnswer = async (
	startAnswer: () => AsyncIterable<string>,
	signal: AbortSignal,
	notify: (action: BriefChatAction) => void,
): Promise<void> => {
	const notifyUnlessAborted = (action: BriefChatAction) => {
		if (!signal.aborted) {
			notify(action);
		}
	};
	try {
		for await (const text of startAnswer()) {
			notifyUnlessAborted({ type: "answerReceived", text });
		}
		notifyUnlessAborted({
			type: "answerEnded",
			progress: { status: "completed" },
		});
	} catch (error) {
		if (!(error instanceof ApplicationError)) {
			throw error;
		}
		notifyUnlessAborted({
			type: "answerEnded",
			progress: { status: "failed", error },
		});
	}
};

/**
 * 指定した日のブリーフについての会話を持ち、AIの回答を少しずつ受け取る。
 * 会話は日付ごとに分けるため、使うコンポーネントには日付を `key` に渡し、日付が変わったら作り直すこと
 * （作り直すと受信が止まり、会話は空に戻る）。
 * 画面を閉じたら受信を止める。ApplicationError 以外のエラーは Error Boundary に任せる
 */
export const useBriefChat = (
	askBriefQuestion: AskBriefQuestion,
	date: CalendarDate,
): UseBriefChatResult => {
	const [turns, dispatch] = useReducer(briefChatReducer, []);
	const [unexpected, setUnexpected] = useState<{
		readonly error: unknown;
	} | null>(null);
	// 回答中だけ値を持つ。描画を待たずに分かるため、続けて押されても二重に送らない
	const answeringRef = useRef<AbortController | null>(null);

	useEffect(() => () => answeringRef.current?.abort(), []);

	// 描画中に投げたエラーは、React が外側のいちばん近い Error Boundary に渡す
	if (unexpected !== null) {
		throw unexpected.error;
	}

	const send = (
		{ question, model, effort }: ChatQuestion,
		startAction: BriefChatAction,
	) => {
		if (answeringRef.current !== null) {
			return;
		}
		const abortController = new AbortController();
		const { signal } = abortController;
		answeringRef.current = abortController;
		dispatch(startAction);
		const history = toChatHistory(turns);
		void receiveAnswer(
			() =>
				askBriefQuestion({ question, model, effort, date, history }, signal),
			signal,
			dispatch,
		)
			.catch((error: unknown) => setUnexpected({ error }))
			.finally(() => {
				// 停止してすぐ次の質問を送ったときに、次の質問の分を消さない
				if (answeringRef.current === abortController) {
					answeringRef.current = null;
				}
			});
	};

	const ask = (question: ChatQuestion) =>
		send(question, { type: "asked", question });

	const retry = () => {
		const lastTurn = turns.at(-1);
		if (lastTurn?.progress.status === "failed") {
			send(lastTurn, { type: "retried" });
		}
	};

	const stop = () => {
		if (answeringRef.current === null) {
			return;
		}
		answeringRef.current.abort();
		answeringRef.current = null;
		dispatch({ type: "answerEnded", progress: { status: "stopped" } });
	};

	return { turns, ask, stop, retry };
};
