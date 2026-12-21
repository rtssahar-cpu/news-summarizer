/**
 * アプリケーションのエラーの基底。画面の最後の受け皿はこれを受け止め、分類を見て表示を決める。
 * 分類は「どこで起きたか」ではなく「誰が何をすべきか」で行う（バックエンドの `use_cases/errors.py` と同じ考え方）。
 * 直接は投げず、分類の下に個別のエラーを作って投げる
 */
export abstract class ApplicationError extends Error {}

/**
 * 外部が原因のエラー（APIが落ちている・通信の失敗・503）。
 * 自分では直せないため、画面は「時間をおいて再読み込み」を出す
 */
export abstract class ExternalServiceError extends ApplicationError {}

/**
 * 自分が原因のエラー（APIの応答の形が想定と違う・500）。
 * コードの修正が必要なため、画面は「不具合」と出す
 */
export abstract class InternalError extends ApplicationError {}

/**
 * ログインし直せば直るエラー（ログインの期限切れ）。
 * 時間をおいても、同じ操作を繰り返しても直らないため、画面は「ログインし直す」を出す
 */
export abstract class SignInRequiredError extends ApplicationError {}

/**
 * 利用者の入力が不正なエラー（URLの日付が実在しない等）。
 * 画面は入力を直すように出す（今日の日付に戻す等）。
 * 同じ値でもAPIの応答に含まれていた場合は不具合のため、受け取った層で InternalError 側に変換する
 */
export abstract class InvalidInputError extends ApplicationError {}
