import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { detectTextDirection } from "../../entities/text_direction";
import styles from "./chat_answer.module.css";

type ChatAnswerProps = {
	/** AIの回答（Markdown）。届いた途中の文字列でもよい */
	readonly answer: string;
};

// 描画のたびに作り直さないよう、コンポーネントの外に置く
const REMARK_PLUGINS = [remarkGfm];

const MARKDOWN_COMPONENTS: Components = {
	// 元記事のリンクと同じく別のタブで開き、開いた先からこの画面を操作させない
	a: ({ href, children }) => (
		<a href={href} target="_blank" rel="noopener noreferrer">
			{children}
		</a>
	),
	// 記事に仕込まれた指示でAIが画像のURLを書くと、表示しただけで外部と通信するため、説明の文字だけを出す
	img: ({ alt }) => <span>{alt}</span>,
	// 幅の広い表は、対話欄からはみ出さずに表だけを横にスクロールさせる
	table: ({ children }) => (
		<div className={styles.tableScroll}>
			<table>{children}</table>
		</div>
	),
};

/** AIの回答をMarkdown（箇条書き・表など）として表示する。回答に含まれるHTMLは描画しない */
export const ChatAnswer = ({ answer }: ChatAnswerProps) => (
	<div className={styles.answer} dir={detectTextDirection(answer)}>
		<Markdown remarkPlugins={REMARK_PLUGINS} components={MARKDOWN_COMPONENTS}>
			{answer}
		</Markdown>
	</div>
);
