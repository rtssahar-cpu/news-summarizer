// 時間をおけば直る見込みがある状態（ゲートウェイの障害・メンテナンス中・タイムアウト）
const TEMPORARILY_UNAVAILABLE_STATUSES: ReadonlySet<number> = new Set([
	502, 503, 504,
]);

export const isTemporarilyUnavailable = (status: number): boolean =>
	TEMPORARILY_UNAVAILABLE_STATUSES.has(status);

/**
 * ログインの期限が切れると、APIの代わりにログイン画面への転送が返る。転送先は別のサイトで、たどると
 * 通信の失敗と区別できないため、APIを呼ぶときはこの指定を付けて転送をたどらない
 */
export const DO_NOT_FOLLOW_REDIRECT = {
	redirect: "manual",
} as const satisfies RequestInit;

/** ログインの期限切れか。転送（APIは転送を返さない）と401を期限切れとみなす */
export const isSessionExpired = (response: Response): boolean =>
	response.type === "opaqueredirect" || response.status === 401;
