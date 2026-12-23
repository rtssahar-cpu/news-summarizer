import { useTranslation } from "react-i18next";
import {
	type CalendarDate,
	formatCalendarDate,
} from "../../entities/calendar_date";
import type { AskBriefQuestion } from "../../use_cases/ask_brief_question";
import type { LoadDailyBrief } from "../../use_cases/daily_brief";
import { useBriefChat } from "../hooks/use_brief_chat";
import { useBriefDateFromUrl } from "../hooks/use_brief_date_from_url";
import { type DailyBriefState, useDailyBrief } from "../hooks/use_daily_brief";
import { useDocumentLanguage } from "../hooks/use_document_language";
import { useHasChatColumn } from "../hooks/use_has_chat_column";
import { useIsWideScreen } from "../hooks/use_is_wide_screen";
import { BriefChatPanel } from "./brief_chat_panel";
import { BriefContent } from "./brief_content";
import { BriefHeader } from "./brief_header";
import styles from "./brief_page.module.css";
import statusStyles from "./brief_status.module.css";
import { LanguageSwitcher } from "./language_switcher";
import { NarrowBriefLayout } from "./narrow_brief_layout";
import { WideBriefLayout } from "./wide_brief_layout";

type BriefPageProps = {
	/** main.tsx で作った同じ関数を渡し続けること（作り直すと読み込み直す） */
	readonly loadDailyBrief: LoadDailyBrief;
	readonly askBriefQuestion: AskBriefQuestion;
	/** 日本時間の今日。日付の指定がないときの表示と、今日より先へ進めない判定に使う */
	readonly today: CalendarDate;
};

type DailyBriefViewProps = {
	readonly loadDailyBrief: LoadDailyBrief;
	readonly askBriefQuestion: AskBriefQuestion;
	readonly date: CalendarDate;
	readonly latestDate: CalendarDate;
	readonly onNavigate: (date: CalendarDate) => void;
};

/** AIに質問できるのは、記事が1件以上ある日だけ（0件の日はAPIが404を返す） */
const hasArticles = (state: DailyBriefState): boolean =>
	state.status === "loaded" &&
	state.brief.categorizedArticles.length +
		state.brief.uncategorizedArticles.length >
		0;

/**
 * 日付が決まったあとの画面（見出しと本体、対話欄）。useDailyBrief を条件付きで呼ばないためにコンポーネントを分ける。
 * 会話はここで持ち、対話欄を閉じても、画面の幅でレイアウトが変わっても残す
 */
const DailyBriefView = ({
	loadDailyBrief,
	askBriefQuestion,
	date,
	latestDate,
	onNavigate,
}: DailyBriefViewProps) => {
	const { state, reload } = useDailyBrief(loadDailyBrief, date);
	const chat = useBriefChat(askBriefQuestion, date);
	const isWideScreen = useIsWideScreen();
	const hasChatColumn = useHasChatColumn(
		state.status === "loading" ? null : hasArticles(state),
	);

	const briefColumn = (
		<main className={styles.page}>
			<LanguageSwitcher />
			<BriefHeader
				date={date}
				latestDate={latestDate}
				onNavigate={onNavigate}
			/>
			<BriefContent state={state} onReload={reload} />
		</main>
	);
	const chatPanel = hasArticles(state) ? (
		<BriefChatPanel chat={chat} date={date} />
	) : null;

	return isWideScreen ? (
		<WideBriefLayout
			brief={briefColumn}
			chat={chatPanel}
			hasChatColumn={hasChatColumn}
		/>
	) : (
		<NarrowBriefLayout brief={briefColumn} chat={chatPanel} />
	);
};

/** 防衛ブリーフの画面。表示する日付は URL の ?date= で持ち、不正な日付なら今日へのリンクを出す */
export const BriefPage = ({
	loadDailyBrief,
	askBriefQuestion,
	today,
}: BriefPageProps) => {
	const { t } = useTranslation();
	useDocumentLanguage();
	const { resolution, navigate } = useBriefDateFromUrl(today);

	if (resolution.status === "valid") {
		return (
			<DailyBriefView
				loadDailyBrief={loadDailyBrief}
				askBriefQuestion={askBriefQuestion}
				date={resolution.date}
				latestDate={today}
				onNavigate={navigate}
			/>
		);
	}
	return (
		<main className={styles.page}>
			<LanguageSwitcher />
			<div role="alert" className={statusStyles.status}>
				<p>{t("status.invalidInputError")}</p>
				{/* 新しいタブでも開けるよう href を持たせ、普通のクリックは画面の再読み込みなしで移動する */}
				<a
					href={`?date=${formatCalendarDate(today)}`}
					onClick={(event) => {
						event.preventDefault();
						navigate(today);
					}}
				>
					{t("brief.goToToday")}
				</a>
			</div>
		</main>
	);
};
