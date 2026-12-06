import { InvalidInputError } from "./application_error";

/** 日付の文字列が YYYY-MM-DD の形式でない、または実在しない日付（2月30日など） */
export class InvalidCalendarDateError extends InvalidInputError {
	override readonly name = "InvalidCalendarDateError";

	constructor(text: string) {
		super(`日付は実在する YYYY-MM-DD の形式で指定してください: ${text}`);
	}
}
