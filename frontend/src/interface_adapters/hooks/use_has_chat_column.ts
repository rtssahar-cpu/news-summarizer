import { useState } from "react";

/**
 * 対話欄の列を出すか。記事の読み込み中（canAsk が null）は、直前に決まった結果を引き継ぐ
 * （記事が0件の日から日付を移動したとき、対話欄の列が一瞬だけ映るのを防ぐため）。
 * まだ一度も読み込み終わっていなければ、列の場所を空けておく
 */
export const useHasChatColumn = (canAsk: boolean | null): boolean => {
	const [lastCanAsk, setLastCanAsk] = useState(true);
	// 描画中の更新は、React がこの描画を捨ててすぐやり直すため、古い結果は画面に出ない
	if (canAsk !== null && canAsk !== lastCanAsk) {
		setLastCanAsk(canAsk);
	}
	return canAsk ?? lastCanAsk;
};
