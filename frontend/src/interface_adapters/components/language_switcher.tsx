import { useTranslation } from "react-i18next";
import { LANGUAGES, type Language } from "../../entities/language";
import { saveLanguage } from "../i18n/language_preference";
import styles from "./language_switcher.module.css";

/** 読めない言語の画面でも自分の言語を見つけられるよう、画面の言語によらず、その言語自身の表記で出す */
const NATIVE_LANGUAGE_NAMES: Record<Language, string> = {
	ja: "日本語",
	en: "English",
	he: "עברית",
};

/** 画面の言語を切り替えるボタン。選んだ言語はブラウザに覚えておく */
export const LanguageSwitcher = () => {
	const { t, i18n } = useTranslation();

	const selectLanguage = (language: Language) => {
		saveLanguage(language);
		// 辞書はすべて読み込み済みで、通信しないため失敗しない
		void i18n.changeLanguage(language);
	};

	return (
		<fieldset className={styles.switcher} aria-label={t("language.label")}>
			{LANGUAGES.map((language) => (
				<button
					key={language}
					type="button"
					lang={language}
					aria-pressed={i18n.language === language}
					onClick={() => selectLanguage(language)}
				>
					{NATIVE_LANGUAGE_NAMES[language]}
				</button>
			))}
		</fieldset>
	);
};
