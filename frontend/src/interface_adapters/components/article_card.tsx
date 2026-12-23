import { useTranslation } from "react-i18next";
import type { SummarizedArticle } from "../../entities/article";
import { useArticleText } from "../hooks/use_article_text";
import { translateCategory, translateSource } from "../i18n/display_names";
import { formatPublishedAt } from "../i18n/format_published_at";
import { toArticleElementId } from "./article_anchor";
import styles from "./article_card.module.css";

type ArticleCardProps = {
	readonly article: SummarizedArticle;
};

/** 要約は「概要: …」「時期・今後の予定: …」のように、項目ごとに改行されて届く */
const toSummaryLines = (summaryText: string): readonly string[] =>
	summaryText.split("\n").filter((line) => line.trim() !== "");

/**
 * 記事1件（ソース・タイトル・分類・公開日時・元記事へのリンク・要約）。
 * タイトルと要約は画面の言語の訳で、訳がなければ日本語で表示する
 */
export const ArticleCard = ({ article }: ArticleCardProps) => {
	const { t, i18n } = useTranslation();
	const { title, summaryText, textAttributes } = useArticleText(article);

	return (
		<article id={toArticleElementId(article.articleId)} className={styles.card}>
			<div>
				<p className={styles.source}>{translateSource(t, article.source)}</p>
				<h3 className={styles.title} {...textAttributes}>
					{title}
				</h3>
				{article.matchedCategories.length > 0 && (
					<ul
						className={styles.categories}
						aria-label={t("article.categories")}
					>
						{article.matchedCategories.map((categoryKey) => (
							<li key={categoryKey} className={styles.category}>
								{translateCategory(t, categoryKey)}
							</li>
						))}
					</ul>
				)}
				<footer className={styles.meta}>
					<time dateTime={article.publishedAt.toISOString()}>
						{formatPublishedAt(article.publishedAt, i18n.language)}
					</time>
					{/* 元記事は別のタブで開く。noopener で開いた先からこの画面を操作させない */}
					<a href={article.url} target="_blank" rel="noopener noreferrer">
						{t("article.openOriginal")}
					</a>
				</footer>
			</div>
			<div className={styles.summary}>
				{toSummaryLines(summaryText).map((line) => (
					<p key={line} {...textAttributes}>
						{line}
					</p>
				))}
			</div>
		</article>
	);
};
