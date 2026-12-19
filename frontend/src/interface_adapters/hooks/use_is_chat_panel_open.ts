import { useCallback, useState } from "react";
import { safeLocalStorage } from "./safe_local_storage";

const STORAGE_KEY = "briefChatPanel.isOpen";

/** 閉じたと覚えているときだけ閉じる。初回・知らない値・読めないときは、機能に気づけるよう開いておく */
const readIsOpen = (): boolean =>
	safeLocalStorage.getItem(STORAGE_KEY) !== "false";

export type UseIsChatPanelOpenResult = {
	readonly isOpen: boolean;
	readonly setIsOpen: (isOpen: boolean) => void;
};

/**
 * PCで対話欄を開いているか。ブラウザに覚えておき、次に画面を開いたときも同じ状態にする。
 * スマホは毎回閉じた状態から始めるため、これを使わないこと
 */
export const useIsChatPanelOpen = (): UseIsChatPanelOpenResult => {
	const [isOpen, setIsOpenState] = useState(readIsOpen);
	const setIsOpen = useCallback((nextIsOpen: boolean) => {
		setIsOpenState(nextIsOpen);
		safeLocalStorage.setItem(STORAGE_KEY, String(nextIsOpen));
	}, []);
	return { isOpen, setIsOpen };
};
