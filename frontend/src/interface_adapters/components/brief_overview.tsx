import { useTranslation } from "react-i18next";
import type { SummarizedArticle } from "../../entities/article";
import type {
	BriefOverviewItem,
	BriefOverview as Overview,
} from "../../use_cases/daily_brief";
import { useArticleText } from "../hooks/use_article_text";
import { useLanguage } from "../hooks/use_language";
import { useReturnToLink } from "../hooks/use_return_to_link";
import { revealArticle, toArticleElementId } from "./article_anchor";
import styles from "./brief_overview.module.css";

type ArticleLinkProps = {
	readonly article: SummarizedArticle;
	/** 押したリンクを知らせる（「戻る」でこのリンクに戻すため） */
	readonly onFollow: (link: HTMLElement) => void;
};

/** 同じ画面の記事の要約へのリンク。URL の # で移動し、ブラウザの履歴に積む */
const ArticleLink = ({ article, onFollow }: ArticleLinkProps) => {
	const { title, textAttributes } = useArticleText(article);
	return (
		<a
			href={`#${toArticleElementId(article.articleId)}`}
			onClick={(event) => {
				revealArticle(article.articleId);
				onFollow(event.currentTarget);
			}}
			{...textAttributes}
		>
			{title}
		</a>
	);
};

type OverviewItemProps = {
	readonly item: BriefOverviewItem;
	readonly onFollow: ArticleLinkProps["onFollow"];
};

const OverviewItem = ({ item, onFollow }: OverviewItemProps) => {
	const { t } = useTranslation();
	const language = useLanguage();
	return (
		<li className={styles.item}>
			<h3 className={styles.headline}>{item.headline[language]}</h3>
			<p className={styles.detail}>{item.detail[language]}</p>
			{item.articles.length > 0 && (
				<ul className={styles.links} aria-label={t("overview.articles")}>
					{item.articles.map((article) => (
						<li key={article.articleId}>
							<ArticleLink article={article} onFollow={onFollow} />
						</li>
					))}
				</ul>
			)}
		</li>
	);
};

type BriefOverviewProps = {
	readonly overview: Overview;
};

/** 今日の要点。結論の1文を先に出し、その下に項目を並べる。項目が0件の日は結論だけを表示する */
export const BriefOverview = ({ overview }: BriefOverviewProps) => {
	const { t } = useTranslation();
	const language = useLanguage();
	const rememberLink = useReturnToLink();
	return (
		<section className={styles.overview}>
			<h2 className={styles.heading}>{t("overview.heading")}</h2>
			<p className={styles.conclusion}>{overview.conclusion[language]}</p>
			{overview.items.length > 0 && (
				<ul className={styles.items}>
					{overview.items.map((item) => (
						<OverviewItem
							key={item.headline.ja}
							item={item}
							onFollow={rememberLink}
						/>
					))}
				</ul>
			)}
		</section>
	);
};
