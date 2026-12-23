import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { ArticleSummary } from "./article_summary";

const renderSummary = (summaryText: string) =>
	render(
		<ArticleSummary
			summaryText={summaryText}
			textAttributes={{ lang: "ja", dir: "ltr" }}
		/>,
	);

describe("ArticleSummary", () => {
	test("項目ごとに、項目名と内容を分けて表示する", () => {
		renderSummary("概要: 公表した。\n\n時期・今後の予定：開始: 1月");

		expect(screen.getByText("概要").tagName).toBe("STRONG");
		expect(screen.getByText("公表した。")).toBeDefined();
		expect(screen.getByText("時期・今後の予定").tagName).toBe("STRONG");
		expect(screen.getByText("開始: 1月")).toBeDefined();
	});

	test("項目名のない行は、内容だけをそのまま表示する", () => {
		renderSummary("配備の予定を公表した。");

		expect(screen.getByText("配備の予定を公表した。").tagName).toBe("SPAN");
	});
});
