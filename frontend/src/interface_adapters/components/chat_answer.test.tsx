import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { ChatAnswer } from "./chat_answer";

describe("ChatAnswer", () => {
	test("箇条書きと表を、Markdownとして表示する", () => {
		render(
			<ChatAnswer
				answer={
					"- 防衛省\n- 三菱重工業\n\n| 装備 | 数 |\n|---|---|\n| UUV | 2 |"
				}
			/>,
		);

		expect(
			screen.getAllByRole("listitem").map((item) => item.textContent),
		).toEqual(["防衛省", "三菱重工業"]);
		expect(screen.getByRole("columnheader", { name: "装備" })).toBeDefined();
		expect(screen.getByRole("cell", { name: "UUV" })).toBeDefined();
	});

	test.each([
		["NECが発表しました", "ltr"],
		["NEC הודיעה", "rtl"],
	])("回答「%s」を、回答の言語の向き（%s）で表示する", (answer, direction) => {
		render(<ChatAnswer answer={answer} />);

		expect(screen.getByText(answer).closest("[dir]")?.getAttribute("dir")).toBe(
			direction,
		);
	});

	test("リンクは別のタブで開き、開いた先からこの画面を操作させない", () => {
		render(<ChatAnswer answer="[防衛省](https://www.mod.go.jp/)" />);

		const link = screen.getByRole("link", { name: "防衛省" });
		expect(link.getAttribute("href")).toBe("https://www.mod.go.jp/");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toBe("noopener noreferrer");
	});

	test("スクリプトを実行するリンクは、リンク先を取り除く", () => {
		const { container } = render(
			<ChatAnswer answer="[開く](javascript:alert(1))" />,
		);

		expect(container.querySelector("a")?.getAttribute("href")).toBe("");
	});

	test("画像は読み込まず、説明の文字だけを表示する", () => {
		const { container } = render(
			<ChatAnswer answer="![配備の図](https://example.com/track.png)" />,
		);

		expect(container.querySelector("img")).toBeNull();
		expect(screen.getByText("配備の図")).toBeDefined();
	});

	test("HTMLは要素として描画しない", () => {
		const { container } = render(
			<ChatAnswer answer={'本文 <img src="https://example.com/a.png">'} />,
		);

		expect(container.querySelector("img")).toBeNull();
		expect(container.textContent).toContain("本文");
	});
});
