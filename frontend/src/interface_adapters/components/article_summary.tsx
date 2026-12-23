import type { useArticleText } from "../hooks/use_article_text";
import styles from "./article_summary.module.css";

type SummaryItem = {
	readonly line: string;
	readonly label: string | null;
	readonly content: string;
};

// 項目名は短い。長い文の途中のコロンを区切りと間違えないよう、長さを制限する
const LABELED_LINE = /^([^:：]{1,50})[:：]\s*(\S.*)$/;

/** 要約は「概要: …」「時期・今後の予定: …」のように、項目ごとに改行されて届く。項目名のない行はそのまま出す */
const toSummaryItems = (summaryText: string): readonly SummaryItem[] =>
	summaryText
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "")
		.map((line) => {
			const [, label = null, content = line] = LABELED_LINE.exec(line) ?? [];
			return { line, label, content };
		});

type ArticleSummaryProps = {
	readonly summaryText: string;
	/** 要約の文の言語と向き（画面の言語と違うことがある） */
	readonly textAttributes: ReturnType<typeof useArticleText>["textAttributes"];
};

/** 記事の要約。項目名と内容を分け、幅があれば横に並べる */
export const ArticleSummary = ({
	summaryText,
	textAttributes,
}: ArticleSummaryProps) => (
	<div className={styles.summary} {...textAttributes}>
		{toSummaryItems(summaryText).map(({ line, label, content }) => (
			<p key={line} className={styles.item}>
				{label !== null && <strong className={styles.label}>{label}</strong>}
				<span className={styles.content}>{content}</span>
			</p>
		))}
	</div>
);
