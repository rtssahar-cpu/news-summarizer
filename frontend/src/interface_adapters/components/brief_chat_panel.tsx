import { useId } from "react";
import { useTranslation } from "react-i18next";
import {
	type CalendarDate,
	formatCalendarDate,
} from "../../entities/calendar_date";
import type { UseBriefChatResult } from "../hooks/use_brief_chat";
import styles from "./brief_chat_panel.module.css";
import { ChatQuestionForm } from "./chat_question_form";
import { ChatTurnItem } from "./chat_turn_item";

type BriefChatPanelProps = {
	/** 会話とその操作。閉じても会話を残せるよう、外側で useBriefChat を呼んで渡す */
	readonly chat: UseBriefChatResult;
	/** どの日のブリーフについて質問するか。変わると書きかけの質問と選択を初期値に戻す */
	readonly date: CalendarDate;
};

/** ブリーフについてAIと対話する欄。記事が0件の日はAPIが404を返すため、表示しないこと */
export const BriefChatPanel = ({ chat, date }: BriefChatPanelProps) => {
	const { t } = useTranslation();
	const headingId = useId();
	const { turns, ask, stop, retry } = chat;
	const lastIndex = turns.length - 1;
	const isEmpty = turns.length === 0;

	return (
		<section
			aria-labelledby={headingId}
			className={isEmpty ? `${styles.panel} ${styles.empty}` : styles.panel}
		>
			<h2 id={headingId} className={styles.heading}>
				{t("chat.heading")}
			</h2>
			{!isEmpty && (
				<div className={styles.scroll}>
					<ol className={styles.turns}>
						{turns.map((turn, index) => (
							<ChatTurnItem
								// biome-ignore lint/suspicious/noArrayIndexKey: 会話は末尾に足すだけで、並べ替えも削除もしないため
								key={index}
								turn={turn}
								onRetry={index === lastIndex ? retry : undefined}
							/>
						))}
					</ol>
				</div>
			)}
			<div className={styles.composer}>
				<ChatQuestionForm
					key={formatCalendarDate(date)}
					isAnswering={turns.at(-1)?.progress.status === "answering"}
					onSubmit={ask}
					onStop={stop}
				/>
			</div>
		</section>
	);
};
