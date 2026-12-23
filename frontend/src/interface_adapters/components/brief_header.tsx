import { useTranslation } from "react-i18next";
import {
	type CalendarDate,
	isBeforeCalendarDate,
	nextDay,
	previousDay,
} from "../../entities/calendar_date";
import { formatBriefDate } from "../i18n/format_calendar_date";
import styles from "./brief_header.module.css";
import buttonStyles from "./pill_button.module.css";

type BriefHeaderProps = {
	/** 表示中のブリーフの日付 */
	readonly date: CalendarDate;
	/** 移動できるいちばん新しい日付（今日）。これより先へは進めない */
	readonly latestDate: CalendarDate;
	/** 前日・翌日のボタンが押されたときに、移動先の日付を受け取る（日付は親が持つ） */
	readonly onNavigate: (date: CalendarDate) => void;
};

/** 見出し（「12月16日(水) 防衛ブリーフ」）と、前日・翌日へ移動するボタン */
export const BriefHeader = ({
	date,
	latestDate,
	onNavigate,
}: BriefHeaderProps) => {
	const { t, i18n } = useTranslation();
	const canGoNext = isBeforeCalendarDate(date, latestDate);

	return (
		<header className={styles.header}>
			<h1 className={styles.heading}>
				{t("brief.heading", { date: formatBriefDate(date, i18n.language) })}
			</h1>
			<div className={styles.navigation}>
				<button
					type="button"
					className={buttonStyles.outlined}
					onClick={() => onNavigate(previousDay(date))}
				>
					{t("brief.previousDay")}
				</button>
				<button
					type="button"
					className={buttonStyles.outlined}
					disabled={!canGoNext}
					onClick={() => onNavigate(nextDay(date))}
				>
					{t("brief.nextDay")}
				</button>
			</div>
		</header>
	);
};
