import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test, vi } from "vitest";
import { createI18n } from "../i18n/create_i18n";
import { ChatOptionSelects, type ChatOptions } from "./chat_option_selects";

const renderSelects = (options: ChatOptions) => {
	const onChange = vi.fn<(options: ChatOptions) => void>();
	render(
		<I18nextProvider i18n={createI18n()}>
			<ChatOptionSelects options={options} onChange={onChange} />
		</I18nextProvider>,
	);
	return { onChange };
};

const select = (name: string) =>
	screen.getByRole<HTMLSelectElement>("combobox", { name });
const optionLabels = (name: string) =>
	[...select(name).options].map((option) => option.textContent);

describe("ChatOptionSelects", () => {
	test("選択肢を表示名で並べ、今の値を選んだ状態にする", () => {
		renderSelects({ model: "opus", effort: "medium" });

		expect(optionLabels("モデル")).toEqual([
			"Haiku（速い・安い）",
			"Sonnet（標準）",
			"Opus（高性能・高い）",
		]);
		expect(optionLabels("考える量")).toEqual(["少なめ", "普通", "多め"]);
		expect(select("モデル").value).toBe("opus");
		expect(select("考える量").value).toBe("medium");
	});

	test("モデルを変えると、考える量はそのままで知らせる", () => {
		const { onChange } = renderSelects({ model: "sonnet", effort: "high" });
		fireEvent.change(select("モデル"), { target: { value: "haiku" } });

		expect(onChange).toHaveBeenCalledExactlyOnceWith({
			model: "haiku",
			effort: "high",
		});
	});

	test("考える量を変えると、モデルはそのままで知らせる", () => {
		const { onChange } = renderSelects({ model: "opus", effort: "low" });
		fireEvent.change(select("考える量"), { target: { value: "medium" } });

		expect(onChange).toHaveBeenCalledExactlyOnceWith({
			model: "opus",
			effort: "medium",
		});
	});
});
