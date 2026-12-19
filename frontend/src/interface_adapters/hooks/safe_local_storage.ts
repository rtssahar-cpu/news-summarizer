/**
 * 使えなくてもエラーにならない localStorage。ブラウザの設定で保存が禁止されていると、触れただけで例外になるため。
 * 画面の好み（対話欄の開閉・幅）のように、覚えられなくても困らないものだけに使う
 */
export const safeLocalStorage: Pick<Storage, "getItem" | "setItem"> = {
	getItem: (key) => {
		try {
			return window.localStorage.getItem(key);
		} catch {
			return null;
		}
	},
	setItem: (key, value) => {
		try {
			window.localStorage.setItem(key, value);
		} catch {
			// 次に開いたときに初期値に戻るだけなので、利用者には伝えず続ける
		}
	},
};
