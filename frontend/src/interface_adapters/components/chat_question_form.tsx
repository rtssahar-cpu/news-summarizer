import { type KeyboardEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { detectTextDirection } from "../../entities/text_direction";
import {
	countCharacters,
	MAX_QUESTION_LENGTH,
} from "../../use_cases/ask_brief_question";
import type { ChatQuestion } from "../hooks/brief_chat_state";
import { useLanguage } from "../hooks/use_language";
import { ChatOptionSelects, type ChatOptions } from "./chat_option_selects";
import { ChatQuestionActions } from "./chat_question_actions";
import styles from "./chat_question_form.module.css";

type ChatQuestionFormProps = {
	/** 回答中は次の質問を送れない（入力はできる）。代わりに「停止」を出す */
	readonly isAnswering: boolean;
	readonly onSubmit: (question: ChatQuestion) => void;
	readonly onStop: () => void;
};

// バックエンドの省略時と同じ値（backend の brief_chat_schemas.py）
const DEFAULT_OPTIONS: ChatOptions = { model: "sonnet", effort: "low" };

/** Enter だけなら改行。日本語の変換中のキー操作では送らない */
const isSendShortcut = (event: KeyboardEvent): boolean =>
	event.key === "Enter" &&
	(event.ctrlKey || event.metaKey) &&
	!event.nativeEvent.isComposing;

/** AIへの質問の入力欄、モデルと考える量の選択、送信・停止のボタン。空・長すぎる質問は送らせない */
export const ChatQuestionForm = ({
	isAnswering,
	onSubmit,
	onStop,
}: ChatQuestionFormProps) => {
	const { t } = useTranslation();
	const language = useLanguage();
	const errorId = useId();
	const [text, setText] = useState("");
	// 送ったあとも残し、次の質問に引き継ぐ
	const [options, setOptions] = useState(DEFAULT_OPTIONS);
	const question = text.trim();
	const length = countCharacters(question);
	const isTooLong = length > MAX_QUESTION_LENGTH;
	const canSend = !isAnswering && question !== "" && !isTooLong;

	const submit = () => {
		if (canSend) {
			onSubmit({ question, ...options, language });
			setText("");
		}
	};

	return (
		<form
			className={styles.form}
			onSubmit={(event) => {
				event.preventDefault();
				submit();
			}}
		>
			<div className={styles.box}>
				<textarea
					className={styles.input}
					rows={3}
					value={text}
					// 空のときは、案内の文（placeholder）に合わせて画面の向きのままにする
					dir={text === "" ? undefined : detectTextDirection(text)}
					onChange={(event) => setText(event.target.value)}
					onKeyDown={(event) => {
						if (isSendShortcut(event)) {
							event.preventDefault();
							submit();
						}
					}}
					aria-label={t("chat.question")}
					aria-invalid={isTooLong}
					aria-describedby={isTooLong ? errorId : undefined}
					placeholder={t("chat.questionPlaceholder")}
				/>
				<div className={styles.footer}>
					<ChatOptionSelects options={options} onChange={setOptions} />
					<ChatQuestionActions
						isAnswering={isAnswering}
						canSend={canSend}
						onStop={onStop}
					/>
				</div>
			</div>
			{isTooLong && (
				<p id={errorId} className={styles.error}>
					{t("chat.questionTooLong", { max: MAX_QUESTION_LENGTH, length })}
				</p>
			)}
		</form>
	);
};
