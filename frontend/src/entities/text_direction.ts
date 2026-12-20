/** 文字を並べる向き。HTML の dir 属性にそのまま渡せる（ltr: 左から右、rtl: 右から左） */
export type TextDirection = "ltr" | "rtl";

const HEBREW_LETTER = /\p{Script=Hebrew}/u;

/**
 * 利用者やAIが書いた文の向きを、画面の言語によらず中身から決める。ヘブライ文字を含めば右から左にする。
 * 最初の文字で決める dir="auto" は、"NEC" などの社名で始まるヘブライ語の文を左から右と誤るため使わない
 */
export const detectTextDirection = (text: string): TextDirection =>
	HEBREW_LETTER.test(text) ? "rtl" : "ltr";
