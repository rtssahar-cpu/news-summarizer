import { InvalidInputError } from "./application_error";

/** 日付の文字列が YYYY-MM-DD の形式でない、または実在しない日付（2月30日など） */
export class InvalidCalendarDateError extends InvalidInputError {
	override readonly name = "InvalidCalendarDateError";

	constructor(text: string) {
		super(`日付は実在する YYYY-MM-DD の形式で指定してください: ${text}`);
	}
}

/** ブリーフの日付が今日（日本時間）より先。まだ記事がない日は表示できない */
export class FutureBriefDateError extends InvalidInputError {
	override readonly name = "FutureBriefDateError";

	constructor(text: string) {
		super(`今日より先の日付のブリーフは表示できません: ${text}`);
	}
}
