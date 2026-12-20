import { type Language, resolveLanguage } from "../../entities/language";
import { safeLocalStorage } from "../hooks/safe_local_storage";

const STORAGE_KEY = "language";

/** 画面を開いたときの言語。前に選んだ言語がなければ、ブラウザの言語設定に合わせる */
export const readPreferredLanguage = (): Language =>
	resolveLanguage(safeLocalStorage.getItem(STORAGE_KEY), navigator.languages);

/** 利用者が選んだ言語を覚える。自動で決めた言語は、後でブラウザの設定を変えたときに合わせられるよう保存しない */
export const saveLanguage = (language: Language): void =>
	safeLocalStorage.setItem(STORAGE_KEY, language);
