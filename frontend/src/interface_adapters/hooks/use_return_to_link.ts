import { useCallback, useEffect, useRef } from "react";

/**
 * ページ内のリンク（URL の #）で移動したあと、ブラウザの「戻る」で、押したリンクが見える位置に戻す。
 * ブラウザが位置を戻すのはページ全体のスクロールだけで、列ごとにスクロールするPCのレイアウトでは戻らないため。
 * リンクを押したときに、返り値の関数へその要素を渡すこと
 */
export const useReturnToLink = (): ((link: HTMLElement) => void) => {
	const followedLinkRef = useRef<HTMLElement | null>(null);

	useEffect(() => {
		const returnToLink = () => {
			// popstate はリンクで移動したときにも起きるため、# がない URL に戻ったときだけ動かす
			if (window.location.hash === "") {
				// nearest は、ブラウザが位置を戻していて、もう見えているときは動かさない
				followedLinkRef.current?.scrollIntoView({ block: "nearest" });
				followedLinkRef.current = null;
			}
		};
		window.addEventListener("popstate", returnToLink);
		return () => window.removeEventListener("popstate", returnToLink);
	}, []);

	return useCallback((link) => {
		followedLinkRef.current = link;
	}, []);
};
