import { useTranslation } from "react-i18next";
import {
	type SummarizedArticle,
	selectArticleText,
} from "../../entities/article";
import { useLanguage } from "../hooks/use_language";
import { translateCategory, translateSource } from "../i18n/display_names";
import { formatPublishedAt } from "../i18n/format_published_at";
import styles from "./article_card.module.css";

type ArticleCardProps = {
	readonly article: SummarizedArticle;
};

/**
 * 記事1件（タイトル・分類・要約・ソースと公開日時・元記事へのリンク）。
 * タイトルと要約は画面の言語の訳で、訳がなければ日本語で表示する
 */
export const ArticleCard = ({ article }: ArticleCardProps) => {
	const { t, i18n } = useTranslation();
	const text = selectArticleText(article, useLanguage());
	// 訳がない記事は画面の言語と違う日本語になる。句読点の位置などが崩れないよう、実際の文の言語と向きを付ける
	const textAttributes = {
		lang: text.language,
		dir: i18n.dir(text.language),
	};

	return (
		<article className={styles.card}>
			<h2 className={styles.title} {...textAttributes}>
				{text.title}
			</h2>
			{article.matchedCategories.length > 0 && (
				<ul className={styles.categories} aria-label={t("article.categories")}>
					{article.matchedCategories.map((categoryKey) => (
						<li key={categoryKey} className={styles.category}>
							{translateCategory(t, categoryKey)}
						</li>
					))}
				</ul>
			)}
			<p className={styles.summary} {...textAttributes}>
				{text.summaryText}
			</p>
			<footer className={styles.meta}>
				<span>{translateSource(t, article.source)}</span>
				<time dateTime={article.publishedAt.toISOString()}>
					{formatPublishedAt(article.publishedAt, i18n.language)}
				</time>
				{/* 元記事は別のタブで開く。noopener で開いた先からこの画面を操作させない */}
				<a href={article.url} target="_blank" rel="noopener noreferrer">
					{t("article.openOriginal")}
				</a>
			</footer>
		</article>
	);
};
