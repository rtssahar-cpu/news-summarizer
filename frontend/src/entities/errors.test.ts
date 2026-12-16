import { describe, expect, test } from "vitest";
import {
	ApplicationError,
	ExternalServiceError,
	InternalError,
	InvalidInputError,
} from "./application_error";
import { FutureBriefDateError, InvalidCalendarDateError } from "./errors";

describe("InvalidCalendarDateError", () => {
	const error = new InvalidCalendarDateError("2026-02-30");

	test("利用者の入力の誤り（InvalidInputError）に分類される", () => {
		expect(error).toBeInstanceOf(InvalidInputError);
		expect(error).toBeInstanceOf(ApplicationError);
		expect(error).toBeInstanceOf(Error);
		expect(error).not.toBeInstanceOf(ExternalServiceError);
		expect(error).not.toBeInstanceOf(InternalError);
	});

	test("名前と、不正な値を含むメッセージを持つ", () => {
		expect(error.name).toBe("InvalidCalendarDateError");
		expect(error.message).toContain("2026-02-30");
	});
});

describe("FutureBriefDateError", () => {
	const error = new FutureBriefDateError("2026-12-17");

	test("利用者の入力の誤り（InvalidInputError）に分類される", () => {
		expect(error).toBeInstanceOf(InvalidInputError);
		expect(error).not.toBeInstanceOf(ExternalServiceError);
		expect(error).not.toBeInstanceOf(InternalError);
	});

	test("名前と、不正な値を含むメッセージを持つ", () => {
		expect(error.name).toBe("FutureBriefDateError");
		expect(error.message).toContain("2026-12-17");
	});
});
