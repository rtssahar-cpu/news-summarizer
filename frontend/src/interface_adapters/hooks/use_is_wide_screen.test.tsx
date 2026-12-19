import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { useIsWideScreen } from "./use_is_wide_screen";

/** jsdom には matchMedia がないため、幅をテストから変えられる偽物に差し替える */
const stubScreenWidth = (initialWidth: number) => {
	const screen = { width: initialWidth };
	const changes = new EventTarget();
	const removeEventListener = vi.fn(changes.removeEventListener.bind(changes));
	vi.stubGlobal("matchMedia", (query: string) => ({
		get matches() {
			const minWidth = /^\(min-width: (\d+)px\)$/.exec(query)?.[1];
			return screen.width >= Number(minWidth);
		},
		addEventListener: changes.addEventListener.bind(changes),
		removeEventListener,
	}));
	const resize = (width: number) =>
		act(() => {
			screen.width = width;
			changes.dispatchEvent(new Event("change"));
		});
	return { resize, removeEventListener };
};

describe("useIsWideScreen", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	test.each([
		[767, false],
		[768, true],
	])("幅が%ipxなら%s", (width, expected) => {
		stubScreenWidth(width);
		const { result } = renderHook(() => useIsWideScreen());
		expect(result.current).toBe(expected);
	});

	test("表示中に幅が変わったら、判定も変わる", () => {
		const { resize } = stubScreenWidth(390);
		const { result } = renderHook(() => useIsWideScreen());
		resize(844);
		expect(result.current).toBe(true);
		resize(390);
		expect(result.current).toBe(false);
	});

	test("画面から消えたら、幅の変化を受け取るのをやめる", () => {
		const { removeEventListener } = stubScreenWidth(1024);
		const { unmount } = renderHook(() => useIsWideScreen());
		expect(removeEventListener).not.toHaveBeenCalled();
		unmount();
		expect(removeEventListener).toHaveBeenCalledOnce();
	});
});
