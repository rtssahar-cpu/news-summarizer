import { useEffect } from "react";
import { useTranslation } from "react-i18next";

/**
 * ページ全体の言語（<html lang>）とタブの題名を、画面の言語に合わせる。
 * lang が違うと、読み上げの発音やブラウザの自動翻訳の提案が、実際の言語とずれるため
 */
export const useDocumentLanguage = (): void => {
	const { t, i18n } = useTranslation();
	const { language } = i18n;
	const title = t("brief.pageTitle");

	useEffect(() => {
		document.documentElement.lang = language;
		document.title = title;
	}, [language, title]);
};
