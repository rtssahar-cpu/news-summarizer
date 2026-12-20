import { useEffect } from "react";
import { useTranslation } from "react-i18next";

/**
 * ページ全体の言語（<html lang>）・文字の向き（<html dir>）とタブの題名を、画面の言語に合わせる。
 * lang が違うと、読み上げの発音やブラウザの自動翻訳の提案が、実際の言語とずれるため。
 * dir を rtl（右から左）にすると、CSSを論理プロパティで書いてあるため、画面全体が左右反転する
 */
export const useDocumentLanguage = (): void => {
	const { t, i18n } = useTranslation();
	const { language } = i18n;
	const direction = i18n.dir(language);
	const title = t("brief.pageTitle");

	useEffect(() => {
		document.documentElement.lang = language;
		document.documentElement.dir = direction;
		document.title = title;
	}, [language, direction, title]);
};
