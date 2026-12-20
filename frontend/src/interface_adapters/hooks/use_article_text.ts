import { useTranslation } from "react-i18next";
import {
	type SummarizedArticle,
	selectArticleText,
} from "../../entities/article";
import { useLanguage } from "./use_language";

/**
 * 記事のタイトル・要約を画面の言語で取り出す。訳がない記事は、画面の言語と違う日本語になる。
 * 句読点の位置などが崩れないよう、文を表示する要素には textAttributes（実際の文の言語と向き）を付けること
 */
export const useArticleText = (article: SummarizedArticle) => {
	const { i18n } = useTranslation();
	const { language, title, summaryText } = selectArticleText(
		article,
		useLanguage(),
	);
	return {
		title,
		summaryText,
		textAttributes: { lang: language, dir: i18n.dir(language) },
	};
};
