import { createInstance, type i18n } from "i18next";
import { en } from "./en";
import { he } from "./he";
import { ja } from "./ja";

export const DEFAULT_NAMESPACE = "translation";

/** 辞書を持つ言語 */
export const resources = {
	ja: { [DEFAULT_NAMESPACE]: ja },
	en: { [DEFAULT_NAMESPACE]: en },
	he: { [DEFAULT_NAMESPACE]: he },
} as const;

/**
 * すべての言語の辞書を読み込んだ i18next のインスタンスを作る（最初の言語は日本語）。
 * 全体で共有するインスタンス（i18next の既定）は使わず、main.tsx で作って I18nextProvider で渡す
 * （テストではテストごとに作り、状態を持ち越さないため）
 */
export const createI18n = (): i18n => {
	const instance = createInstance({
		resources,
		lng: "ja",
		fallbackLng: "ja",
		defaultNS: DEFAULT_NAMESPACE,
		// 辞書をコードに含めているため、init を同期で済ませ、最初の描画から文言を出す
		initAsync: false,
		// React が表示時にエスケープするため、i18next でのエスケープは二重になる
		interpolation: { escapeValue: false },
	});
	// initAsync: false のとき init は同期で終わる（返る Promise は待たなくてよい）
	void instance.init();
	return instance;
};
