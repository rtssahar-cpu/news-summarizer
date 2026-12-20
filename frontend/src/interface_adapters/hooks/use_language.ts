import { useTranslation } from "react-i18next";
import { type Language, resolveLanguage } from "../../entities/language";

/** 画面の言語。i18next は文字列で持つため、対応している言語の型に直して返す */
export const useLanguage = (): Language => {
	const { i18n } = useTranslation();
	return resolveLanguage(i18n.language, []);
};
