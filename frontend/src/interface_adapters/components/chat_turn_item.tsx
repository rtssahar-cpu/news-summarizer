import { useTranslation } from "react-i18next";
import {
	type ApplicationError,
	ExternalServiceError,
	InvalidInputError,
	SignInRequiredError,
} from "../../entities/application_error";
import { detectTextDirection } from "../../entities/text_direction";
import type { ChatTurn } from "../hooks/brief_chat_state";
import { ChatAnswer } from "./chat_answer";
import styles from "./chat_turn_item.module.css";
import { SignInAgainNotice } from "./sign_in_again_notice";

type ChatTurnItemProps = {
	readonly turn: ChatTurn;
	/** 「再送」ボタンで呼ぶ。送り直せるのは最後の質問だけのため、それより前の質問には渡さない */
	readonly onRetry?: () => void;
};

type ErrorMessageKey =
	"chat.externalServiceError" | "chat.internalError" | "chat.invalidInputError";

/** エラーの分類（誰が何をすべきか）から文言を決める。分類に当てはまらないものは不具合として扱う */
const toErrorMessageKey = (error: ApplicationError): ErrorMessageKey => {
	if (error instanceof ExternalServiceError) {
		return "chat.externalServiceError";
	}
	if (error instanceof InvalidInputError) {
		return "chat.invalidInputError";
	}
	return "chat.internalError";
};

/** 回答の下に出す、回答の状態。最後まで届いたら何も出さない */
const AnswerProgressNote = ({ turn, onRetry }: ChatTurnItemProps) => {
	const { t } = useTranslation();
	const { progress } = turn;

	switch (progress.status) {
		case "answering":
			return (
				<p role="status" className={styles.answering}>
					{t("chat.answering")}
				</p>
			);
		case "completed":
			return null;
		case "stopped":
			return <p className={styles.stopped}>{t("chat.stopped")}</p>;
		case "failed":
			if (progress.error instanceof SignInRequiredError) {
				return <SignInAgainNotice />;
			}
			return (
				<div role="alert">
					<p>{t(toErrorMessageKey(progress.error))}</p>
					{/* 不具合・入力の誤りは、同じ内容を送り直しても直らないため出さない */}
					{onRetry && progress.error instanceof ExternalServiceError && (
						<button type="button" onClick={onRetry}>
							{t("chat.retry")}
						</button>
					)}
				</div>
			);
	}
};

/** 質問1つと、その回答。停止・失敗しても、届いた分の回答は表示したままにする。`<ol>` の中に置く */
export const ChatTurnItem = ({ turn, onRetry }: ChatTurnItemProps) => (
	<li className={styles.turn}>
		<p className={styles.question}>
			{/* 向きは中の文にだけ付ける（吹き出しに付けると、行末側に寄せる向きまで変わるため） */}
			<span
				className={styles.questionText}
				dir={detectTextDirection(turn.question)}
			>
				{turn.question}
			</span>
		</p>
		{turn.answer !== "" && <ChatAnswer answer={turn.answer} />}
		<AnswerProgressNote turn={turn} onRetry={onRetry} />
	</li>
);
