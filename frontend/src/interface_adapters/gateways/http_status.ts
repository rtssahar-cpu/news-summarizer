// 時間をおけば直る見込みがある状態（ゲートウェイの障害・メンテナンス中・タイムアウト）
const TEMPORARILY_UNAVAILABLE_STATUSES: ReadonlySet<number> = new Set([
	502, 503, 504,
]);

export const isTemporarilyUnavailable = (status: number): boolean =>
	TEMPORARILY_UNAVAILABLE_STATUSES.has(status);
