import { useId } from "react";
import { useTranslation } from "react-i18next";
import {
	type CalendarDate,
	formatCalendarDate,
} from "../../entities/calendar_date";
import type { AskBriefQuestion } from "../../use_cases/ask_brief_question";
import { useBriefChat } from "../hooks/use_brief_chat";
import styles from "./brief_chat_panel.module.css";
import { ChatQuestionForm } from "./chat_question_form";
import { ChatTurnItem } from "./chat_turn_item";

type BriefChatPanelProps = {
	readonly askBriefQuestion: AskBriefQuestion;
	/** どの日のブリーフについて質問するか。変わると会話は空に戻る */
	readonly date: CalendarDate;
};

/** 1つの日付についての会話。日付が変わったら作り直すこと（useBriefChat の説明を参照） */
const BriefChat = ({ askBriefQuestion, date }: BriefChatPanelProps) => {
	const { t } = useTranslation();
	const headingId = useId();
	const { turns, ask, stop, retry } = useBriefChat(askBriefQuestion, date);
	const lastIndex = turns.length - 1;

	return (
		<section aria-labelledby={headingId}>
			<h2 id={headingId} className={styles.heading}>
				{t("chat.heading")}
			</h2>
			{turns.length > 0 && (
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
			)}
			<ChatQuestionForm
				isAnswering={turns.at(-1)?.progress.status === "answering"}
				onSubmit={ask}
				onStop={stop}
			/>
		</section>
	);
};

/**
 * ブリーフについてAIと対話する欄。記事が0件の日はAPIが404を返すため、表示しないこと。
 * 前の日付の会話を履歴として送らないよう、日付を key に渡して会話を作り直す
 */
export const BriefChatPanel = ({
	askBriefQuestion,
	date,
}: BriefChatPanelProps) => (
	<BriefChat
		key={formatCalendarDate(date)}
		askBriefQuestion={askBriefQuestion}
		date={date}
	/>
);
