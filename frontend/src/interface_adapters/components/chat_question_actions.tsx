import { useTranslation } from "react-i18next";
import styles from "./chat_question_actions.module.css";

type ChatQuestionActionsProps = {
	readonly isAnswering: boolean;
	readonly canSend: boolean;
	readonly onStop: () => void;
};

const SendIcon = () => (
	<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
		<path
			d="M9 15V3M4 8l5-5 5 5"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
		/>
	</svg>
);

const StopIcon = () => (
	<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
		<rect width="12" height="12" rx="2" fill="currentColor" />
	</svg>
);

/** 質問の送信・停止のボタン。質問の `<form>` の中に置く（送信は form の onSubmit で受け取る） */
export const ChatQuestionActions = ({
	isAnswering,
	canSend,
	onStop,
}: ChatQuestionActionsProps) => {
	const { t } = useTranslation();
	return (
		<div className={styles.actions}>
			{/* 「送信」を「停止」に置き換えると、ダブルクリックで送信直後に止まるため、並べて出す */}
			{isAnswering && (
				<button
					type="button"
					className={styles.stop}
					aria-label={t("chat.stop")}
					title={t("chat.stop")}
					onClick={onStop}
				>
					<StopIcon />
				</button>
			)}
			<button
				type="submit"
				className={styles.send}
				aria-label={t("chat.send")}
				disabled={!canSend}
				title={t("chat.sendShortcut")}
			>
				<SendIcon />
			</button>
		</div>
	);
};
