import { useTranslation } from "react-i18next";
import type { SummarizedArticle } from "../../entities/article";
import type { DailyBrief } from "../../use_cases/daily_brief";
import { ArticleCard } from "./article_card";
import styles from "./brief_article_list.module.css";

type BriefArticleListProps = {
	readonly brief: DailyBrief;
};

type ArticleCardsProps = {
	readonly articles: readonly SummarizedArticle[];
	/** カードの先頭に出す見出し。折りたたみの中では、折りたたみの名前が見出しになるため付けない */
	readonly heading?: string;
};

const ArticleCards = ({ articles, heading }: ArticleCardsProps) => (
	<div className={styles.articles}>
		{heading !== undefined && <h2 className={styles.heading}>{heading}</h2>}
		{articles.map((article) => (
			<ArticleCard key={article.articleId} article={article} />
		))}
	</div>
);

/**
 * その日の記事の一覧。分類ありの記事を並べ、分類なしの記事は「その他（n件）」として折りたたむ。
 * 記事が1件もない日は、その旨だけを表示する
 */
export const BriefArticleList = ({ brief }: BriefArticleListProps) => {
	const { t } = useTranslation();
	const { categorizedArticles, uncategorizedArticles } = brief;

	if (categorizedArticles.length === 0 && uncategorizedArticles.length === 0) {
		return <p className={styles.message}>{t("brief.noArticles")}</p>;
	}
	return (
		<>
			{categorizedArticles.length > 0 ? (
				<ArticleCards
					articles={categorizedArticles}
					heading={t("brief.articles")}
				/>
			) : (
				<p className={styles.message}>{t("brief.noCategorizedArticles")}</p>
			)}
			{uncategorizedArticles.length > 0 && (
				// 最初は閉じておき、利用者が開いたときだけ分類なしの記事を見せる
				<details className={styles.uncategorized}>
					<summary className={styles.uncategorizedSummary}>
						{t("brief.uncategorized", { count: uncategorizedArticles.length })}
					</summary>
					<ArticleCards articles={uncategorizedArticles} />
				</details>
			)}
		</>
	);
};
