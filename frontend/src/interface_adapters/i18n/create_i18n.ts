import { createInstance, type i18n } from "i18next";
import { ja } from "./ja";

export const DEFAULT_NAMESPACE = "translation";

/** 辞書を持つ言語。段階3で "en"・"he" を足す */
export const resources = {
	ja: { [DEFAULT_NAMESPACE]: ja },
} as const;

/**
 * 日本語の辞書を読み込んだ i18next のインスタンスを作る。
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
