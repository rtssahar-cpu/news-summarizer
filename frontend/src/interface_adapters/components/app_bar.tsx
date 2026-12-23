import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import styles from "./app_bar.module.css";
import { LanguageSwitcher } from "./language_switcher";

type AppBarProps = {
	/** 行末に置く操作（PCの対話欄の開閉ボタンなど） */
	readonly children?: ReactNode;
};

/** 紙面をかたどった飾り。名前が隣にあるため、読み上げない */
const BriefIcon = () => (
	<svg
		className={styles.icon}
		width="24"
		height="24"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2"
		strokeLinecap="round"
		aria-hidden="true"
	>
		<rect x="3" y="4" width="18" height="16" rx="3" />
		<path d="M7 9h10M7 12.5h10M7 16h6" />
	</svg>
);

/** 画面の一番上の白い帯。アプリの名前と言語の切り替えを置く */
export const AppBar = ({ children }: AppBarProps) => {
	const { t } = useTranslation();
	return (
		<header className={styles.bar}>
			<span className={styles.name}>
				<BriefIcon />
				{t("brief.pageTitle")}
			</span>
			<LanguageSwitcher />
			{children}
		</header>
	);
};
