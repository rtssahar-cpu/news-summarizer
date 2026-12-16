import { useTranslation } from "react-i18next";
import {
	type CalendarDate,
	formatCalendarDate,
} from "../../entities/calendar_date";
import type { LoadDailyBrief } from "../../use_cases/daily_brief";
import { useBriefDateFromUrl } from "../hooks/use_brief_date_from_url";
import { useDailyBrief } from "../hooks/use_daily_brief";
import { BriefContent } from "./brief_content";
import { BriefHeader } from "./brief_header";
import styles from "./brief_page.module.css";

type BriefPageProps = {
	/** main.tsx で作った同じ関数を渡し続けること（作り直すと読み込み直す） */
	readonly loadDailyBrief: LoadDailyBrief;
	/** 日本時間の今日。日付の指定がないときの表示と、今日より先へ進めない判定に使う */
	readonly today: CalendarDate;
};

type DailyBriefViewProps = {
	readonly loadDailyBrief: LoadDailyBrief;
	readonly date: CalendarDate;
	readonly latestDate: CalendarDate;
	readonly onNavigate: (date: CalendarDate) => void;
};

/** 日付が決まったあとの画面（見出しと本体）。useDailyBrief を条件付きで呼ばないためにコンポーネントを分ける */
const DailyBriefView = ({
	loadDailyBrief,
	date,
	latestDate,
	onNavigate,
}: DailyBriefViewProps) => {
	const { state, reload } = useDailyBrief(loadDailyBrief, date);
	return (
		<>
			<BriefHeader
				date={date}
				latestDate={latestDate}
				onNavigate={onNavigate}
			/>
			<BriefContent state={state} onReload={reload} />
		</>
	);
};

/** 防衛ブリーフの画面。表示する日付は URL の ?date= で持ち、不正な日付なら今日へのリンクを出す */
export const BriefPage = ({ loadDailyBrief, today }: BriefPageProps) => {
	const { t } = useTranslation();
	const { resolution, navigate } = useBriefDateFromUrl(today);

	return (
		<main className={styles.page}>
			{resolution.status === "valid" ? (
				<DailyBriefView
					loadDailyBrief={loadDailyBrief}
					date={resolution.date}
					latestDate={today}
					onNavigate={navigate}
				/>
			) : (
				<div role="alert">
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
			)}
		</main>
	);
};
