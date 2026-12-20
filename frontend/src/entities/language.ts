/** 画面の言語。並び順は、切り替えのボタンの並び順になる */
export const LANGUAGES = ["ja", "en", "he"] as const;

export type Language = (typeof LANGUAGES)[number];

/** ブラウザの言語設定に対応する言語が1つもない人には、日本語より読める可能性が高い英語で表示する */
const FALLBACK_LANGUAGE: Language = "en";

const findLanguage = (value: string): Language | undefined =>
	LANGUAGES.find((language) => language === value);

/** "en-US" のような地域付きの言語タグから、対応する言語を探す */
const findLanguageByTag = (tag: string): Language | undefined =>
	findLanguage(tag.toLowerCase().split("-")[0] ?? "");

/**
 * 最初に表示する言語を決める。利用者が前に選んだ言語を優先し、なければ（知らない値も含む）
 * ブラウザの言語設定を希望の順に見て、最初に対応している言語にする
 */
export const resolveLanguage = (
	savedLanguage: string | null,
	browserLanguages: readonly string[],
): Language =>
	findLanguage(savedLanguage ?? "") ??
	browserLanguages
		.map(findLanguageByTag)
		.find((language) => language !== undefined) ??
	FALLBACK_LANGUAGE;
