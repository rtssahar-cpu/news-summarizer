import type { ja } from "./ja";

/** 文言の中身は言語ごとに変わるため、キーの構造だけを残して値を string に広げる */
type SameKeys<T> = {
	readonly [Key in keyof T]: T[Key] extends string ? string : SameKeys<T[Key]>;
};

/** 日本語以外の辞書の型。日本語の辞書とキーが揃っていないと型チェックで失敗する */
export type Dictionary = SameKeys<typeof ja>;
