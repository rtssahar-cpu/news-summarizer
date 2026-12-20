import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { useReturnToLink } from "./use_return_to_link";

/** リンクを押して記事へ移動したところまで進める。jsdom にない scrollIntoView は偽物にする */
const followLink = () => {
	const scrollIntoView = vi.fn<() => void>();
	const link = Object.assign(document.createElement("a"), { scrollIntoView });
	const { result, unmount } = renderHook(() => useReturnToLink());
	result.current(link);
	return { scrollIntoView, unmount };
};

const arriveAt = (url: string) =>
	act(() => {
		window.history.replaceState(null, "", url);
		window.dispatchEvent(new PopStateEvent("popstate"));
	});

afterEach(() => {
	window.history.replaceState(null, "", "/");
});

describe("useReturnToLink", () => {
	test("# のない URL に戻ったら、押したリンクまで1回だけスクロールする", () => {
		const { scrollIntoView } = followLink();

		arriveAt("/?date=2026-12-16");
		arriveAt("/?date=2026-12-16");
		expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
			block: "nearest",
		});
	});

	test("リンクで記事へ移動したとき（# のある URL）は、スクロールしない", () => {
		const { scrollIntoView } = followLink();

		arriveAt("/?date=2026-12-16#article-1");
		expect(scrollIntoView).not.toHaveBeenCalled();
	});

	test("コンポーネントが消えたあとは、スクロールしない", () => {
		const { scrollIntoView, unmount } = followLink();

		unmount();
		arriveAt("/");
		expect(scrollIntoView).not.toHaveBeenCalled();
	});
});
