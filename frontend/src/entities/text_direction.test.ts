import { expect, test } from "vitest";
import { detectTextDirection } from "./text_direction";

test.each([
	["日本語", "NECの発表は？", "ltr"],
	["英語", "What did NEC announce?", "ltr"],
	["ヘブライ語", "מה המחיר?", "rtl"],
	["英字の社名で始まるヘブライ語", "NEC הודיעה על מערכת חדשה", "rtl"],
	["文字のない文", "100", "ltr"],
])("%s の文の向きを決める", (_name, text, expected) => {
	expect(detectTextDirection(text)).toBe(expected);
});
