import { fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test, vi } from "vitest";
import {
	BriefChatUnavailableError,
	InvalidBriefQuestionError,
	SessionExpiredError,
	UnexpectedBriefChatStatusError,
} from "../../use_cases/errors";
import type { ChatTurn } from "../hooks/brief_chat_state";
import { reloadPage } from "../hooks/reload_page";
import { createI18n } from "../i18n/create_i18n";
import { ChatTurnItem } from "./chat_turn_item";

vi.mock("../hooks/reload_page", () => ({ reloadPage: vi.fn<() => void>() }));

const COMPLETED_TURN: ChatTurn = {
	question: "UUVの記事はありますか",
	model: "sonnet",
	effort: "low",
	language: "ja",
	answer: "**2件**あります",
	progress: { status: "completed" },
};

const renderTurn = (turn: Partial<ChatTurn>, onRetry?: () => void) =>
	render(
		<I18nextProvider i18n={createI18n()}>
			<ol>
				<ChatTurnItem turn={{ ...COMPLETED_TURN, ...turn }} onRetry={onRetry} />
			</ol>
		</I18nextProvider>,
	);

describe("ChatTurnItem", () => {
	test("最後まで届いたら、質問と回答だけを表示する", () => {
		renderTurn({});

		expect(screen.getByRole("listitem").textContent).toBe(
			"UUVの記事はありますか2件あります",
		);
		expect(screen.queryByRole("status")).toBeNull();
	});

	test("質問はMarkdownとして扱わず、入力したまま表示する", () => {
		renderTurn({ question: "**UUV**とは" });

		expect(screen.getByText("**UUV**とは")).toBeDefined();
	});

	test("質問を、画面の言語によらず質問の言語の向きで表示する", () => {
		renderTurn({ question: "מה NEC הודיעה?" });

		expect(screen.getByText("מה NEC הודיעה?").dir).toBe("rtl");
	});

	test("回答中は、届いた分と回答中であることを表示する", () => {
		renderTurn({ answer: "途中", progress: { status: "answering" } });

		expect(screen.getByText("途中")).toBeDefined();
		expect(screen.getByRole("status").textContent).toBe("回答中…");
	});

	test("停止したら、届いた分と停止したことを表示する", () => {
		renderTurn({ answer: "途中", progress: { status: "stopped" } });

		expect(screen.getByText("途中")).toBeDefined();
		expect(screen.getByText("回答を停止しました")).toBeDefined();
	});

	test("外部が原因の失敗は、届いた分を残し、再送のボタンで送り直す", () => {
		const onRetry = vi.fn<() => void>();
		const error = new BriefChatUnavailableError("HTTP 503");
		renderTurn(
			{ answer: "途中", progress: { status: "failed", error } },
			onRetry,
		);

		expect(screen.getByText("途中")).toBeDefined();
		expect(screen.getByRole("alert").textContent).toContain(
			"時間をおいてもう一度お試しください",
		);
		fireEvent.click(screen.getByRole("button", { name: "再送" }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	test("ログインの期限切れは、再送ではなく、ログインし直すボタンでページごと開き直す", () => {
		const error = new SessionExpiredError();
		renderTurn({ progress: { status: "failed", error } }, () => undefined);

		expect(screen.queryByRole("button", { name: "再送" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "ログインし直す" }));
		expect(reloadPage).toHaveBeenCalledOnce();
	});

	test("最後の質問でなければ（onRetry がなければ）、再送のボタンを出さない", () => {
		const error = new BriefChatUnavailableError("HTTP 503");
		renderTurn({ progress: { status: "failed", error } });

		expect(screen.getByRole("alert")).toBeDefined();
		expect(screen.queryByRole("button")).toBeNull();
	});

	test.each([
		[new UnexpectedBriefChatStatusError(500), "不具合のため"],
		[new InvalidBriefQuestionError("質問が空です"), "質問の内容や長さ"],
	])(
		"送り直しても直らない失敗（%s）は、再送のボタンを出さない",
		(error, message) => {
			renderTurn({ progress: { status: "failed", error } }, () => undefined);

			expect(screen.getByRole("alert").textContent).toContain(message);
			expect(screen.queryByRole("button")).toBeNull();
		},
	);
});
