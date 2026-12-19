import { useId } from "react";
import { useTranslation } from "react-i18next";
import type {
	ChatModel,
	ThinkingEffort,
} from "../../use_cases/brief_chat_responder";
import type { ChatQuestion } from "../hooks/brief_chat_state";
import styles from "./chat_option_selects.module.css";

/** 回答に使うモデルと、考える量 */
export type ChatOptions = Pick<ChatQuestion, "model" | "effort">;

// 右ほど高性能・よく考えるが、待ち時間が長く、料金が高い
const CHAT_MODELS: readonly ChatModel[] = ["haiku", "sonnet", "opus"];
const THINKING_EFFORTS: readonly ThinkingEffort[] = ["low", "medium", "high"];

type OptionSelectProps<Value extends string> = {
	readonly label: string;
	readonly values: readonly Value[];
	readonly selected: Value;
	readonly toLabel: (value: Value) => string;
	readonly onSelect: (value: Value) => void;
};

/** 見出しの付いた選択欄。画面から届く文字列は、選択肢にある値だけを受け付ける */
const OptionSelect = <Value extends string>({
	label,
	values,
	selected,
	toLabel,
	onSelect,
}: OptionSelectProps<Value>) => {
	const selectId = useId();
	return (
		<div className={styles.option}>
			<label htmlFor={selectId}>{label}</label>
			<select
				id={selectId}
				value={selected}
				onChange={(event) => {
					const value = values.find((item) => item === event.target.value);
					if (value !== undefined) {
						onSelect(value);
					}
				}}
			>
				{values.map((value) => (
					<option key={value} value={value}>
						{toLabel(value)}
					</option>
				))}
			</select>
		</div>
	);
};

type ChatOptionSelectsProps = {
	readonly options: ChatOptions;
	readonly onChange: (options: ChatOptions) => void;
};

/** モデルと考える量の選択欄。選んだ値は持たず、変更後の組を onChange で返す */
export const ChatOptionSelects = ({
	options,
	onChange,
}: ChatOptionSelectsProps) => {
	const { t } = useTranslation();
	return (
		<div className={styles.options}>
			<OptionSelect
				label={t("chat.modelLabel")}
				values={CHAT_MODELS}
				selected={options.model}
				toLabel={(model) => t(`chat.model.${model}`)}
				onSelect={(model) => onChange({ ...options, model })}
			/>
			<OptionSelect
				label={t("chat.effortLabel")}
				values={THINKING_EFFORTS}
				selected={options.effort}
				toLabel={(effort) => t(`chat.effort.${effort}`)}
				onSelect={(effort) => onChange({ ...options, effort })}
			/>
		</div>
	);
};
