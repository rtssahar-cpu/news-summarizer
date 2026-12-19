import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { useIsChatPanelOpen } from "./use_is_chat_panel_open";

const renderIsOpen = () => renderHook(() => useIsChatPanelOpen());

describe("useIsChatPanelOpen", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		window.localStorage.clear();
	});

	test("初めて開いたときは、開いている", () => {
		expect(renderIsOpen().result.current.isOpen).toBe(true);
	});

	test.each([false, true])("%sにすると、次に開いたときも同じ", (isOpen) => {
		const { result, unmount } = renderIsOpen();
		act(() => result.current.setIsOpen(!isOpen));
		act(() => result.current.setIsOpen(isOpen));
		expect(result.current.isOpen).toBe(isOpen);
		unmount();
		expect(renderIsOpen().result.current.isOpen).toBe(isOpen);
	});

	test("保存が禁止されていても、開いた状態で始まり、開閉できる", () => {
		const deny = () => {
			throw new DOMException("denied", "SecurityError");
		};
		vi.stubGlobal("localStorage", { getItem: deny, setItem: deny });
		const { result } = renderIsOpen();
		expect(result.current.isOpen).toBe(true);
		act(() => result.current.setIsOpen(false));
		expect(result.current.isOpen).toBe(false);
	});
});
