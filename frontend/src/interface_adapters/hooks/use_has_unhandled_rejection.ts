import { useEffect, useState } from "react";

/**
 * どこにも受け止められなかった Promise のエラー（unhandledrejection）が起きたか。
 * Error Boundary は非同期の処理のエラーを受け止めないため、window のイベントで拾う
 */
export const useHasUnhandledRejection = (): boolean => {
	const [hasUnhandledRejection, setHasUnhandledRejection] = useState(false);

	useEffect(() => {
		const markAsRejected = () => setHasUnhandledRejection(true);
		window.addEventListener("unhandledrejection", markAsRejected);
		return () =>
			window.removeEventListener("unhandledrejection", markAsRejected);
	}, []);

	return hasUnhandledRejection;
};
