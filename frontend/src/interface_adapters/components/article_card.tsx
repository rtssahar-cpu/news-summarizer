import { useTranslation } from "react-i18next";
import type { SummarizedArticle } from "../../entities/article";
import { translateCategory, translateSource } from "../i18n/display_names";
import { formatPublishedAt } from "../i18n/format_published_at";
import styles from "./article_card.module.css";

/** タイトルと要約は、画面の言語によらず日本語で表示する。dir="rtl" の画面でも句読点の位置が崩れないよう、向きも指定する */
const ARTICLE_TEXT_ATTRIBUTES = { lang: "ja", dir: "ltr" } as const;

type ArticleCardProps = {
	readonly article: SummarizedArticle;
};

/** 記事1件（タイトル・分類・要約・ソースと公開日時・元記事へのリンク） */
export const ArticleCard = ({ article }: ArticleCardProps) => {
	const { t, i18n } = useTranslation();

	return (
		<article className={styles.card}>
			<h2 className={styles.title} {...ARTICLE_TEXT_ATTRIBUTES}>
				{article.title}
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
			<p className={styles.summary} {...ARTICLE_TEXT_ATTRIBUTES}>
				{article.summaryText}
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
