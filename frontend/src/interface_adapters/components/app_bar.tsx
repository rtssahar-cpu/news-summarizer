import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import styles from "./app_bar.module.css";
import { LanguageSwitcher } from "./language_switcher";

type AppBarProps = {
	/** 行末に置く操作（PCの対話欄の開閉ボタンなど） */
	readonly children?: ReactNode;
};

/** 画面の一番上の白い帯。アプリの名前と言語の切り替えを置く */
export const AppBar = ({ children }: AppBarProps) => {
	const { t } = useTranslation();
	return (
		<header className={styles.bar}>
			<span className={styles.name}>{t("brief.pageTitle")}</span>
			<LanguageSwitcher />
			{children}
		</header>
	);
};
