import { useSyncExternalStore } from "react";

/** PCのレイアウト（ブリーフと対話欄の2列）にする幅。これより狭ければスマホのレイアウトにする */
const WIDE_SCREEN_QUERY = "(min-width: 768px)";

const subscribe = (onChange: () => void): (() => void) => {
	const mediaQueryList = window.matchMedia(WIDE_SCREEN_QUERY);
	mediaQueryList.addEventListener("change", onChange);
	return () => mediaQueryList.removeEventListener("change", onChange);
};

const isWideScreen = (): boolean =>
	window.matchMedia(WIDE_SCREEN_QUERY).matches;

/**
 * 画面の幅がPCのレイアウトに足りるか。ウィンドウの幅の変更や、スマホの向きの変更にも追従する。
 * 対話欄の置き方（右の列か全画面の dialog か）は要素ごと変わるため、CSSではなくここで判定する
 */
export const useIsWideScreen = (): boolean =>
	useSyncExternalStore(subscribe, isWideScreen);
