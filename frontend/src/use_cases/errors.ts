import {
	ExternalServiceError,
	InternalError,
	InvalidInputError,
	SignInRequiredError,
} from "../entities/application_error";

/**
 * 記事のAPIが一時的に使えない（502・503・504、通信の失敗）。時間をおけば直る見込みがある。
 * 通信の失敗のときは HTTP の状態がないため `status` は undefined
 */
export class ArticleApiUnavailableError extends ExternalServiceError {
	override readonly name = "ArticleApiUnavailableError";
	readonly status: number | undefined;

	constructor(status: number | undefined, options?: ErrorOptions) {
		super(
			status === undefined
				? "記事のAPIと通信できませんでした"
				: `記事のAPIが一時的に使えません（HTTP ${status}）`,
			options,
		);
		this.status = status;
	}
}

/**
 * 記事のAPIが想定外の HTTP の状態を返した（500、4xx）。
 * 4xx も、APIに渡す値（日付）は画面のコードが作るため不具合として扱う
 */
export class UnexpectedArticleApiStatusError extends InternalError {
	override readonly name = "UnexpectedArticleApiStatusError";
	readonly status: number;

	constructor(status: number) {
		super(`記事のAPIが想定外の状態を返しました（HTTP ${status}）`);
		this.status = status;
	}
}

/** 記事のAPIの応答の形が想定と違う（項目の不足・型の誤り・頼んだ日と違う日の応答など） */
export class InvalidArticleApiResponseError extends InternalError {
	override readonly name = "InvalidArticleApiResponseError";

	constructor(detail: string, options?: ErrorOptions) {
		super(`記事のAPIの応答の形が不正です: ${detail}`, options);
	}
}

/**
 * AIの回答を受け取れない（502・503・504、通信の失敗、回答の途中での失敗・切断）。
 * 時間をおけば直る見込みがある
 */
export class BriefChatUnavailableError extends ExternalServiceError {
	override readonly name = "BriefChatUnavailableError";

	constructor(detail: string, options?: ErrorOptions) {
		super(`AIの回答を受け取れませんでした: ${detail}`, options);
	}
}

/**
 * 対話のAPIが想定外の HTTP の状態を返した（500、4xx）。
 * 記事が0件の日（404）や上限を超えた質問（422）は、画面のコードが送る前に防ぐため不具合として扱う
 */
export class UnexpectedBriefChatStatusError extends InternalError {
	override readonly name = "UnexpectedBriefChatStatusError";
	readonly status: number;

	constructor(status: number) {
		super(`対話のAPIが想定外の状態を返しました（HTTP ${status}）`);
		this.status = status;
	}
}

/** 対話のAPIの応答の形が想定と違う（SSEのイベントの項目の不足・型の誤りなど） */
export class InvalidBriefChatResponseError extends InternalError {
	override readonly name = "InvalidBriefChatResponseError";

	constructor(detail: string, options?: ErrorOptions) {
		super(`対話のAPIの応答の形が不正です: ${detail}`, options);
	}
}

/** AIへの質問が空、または長すぎる。利用者が質問を直せば送れる */
export class InvalidBriefQuestionError extends InvalidInputError {
	override readonly name = "InvalidBriefQuestionError";
}

/** 画面を開いたままログインの期限が切れ、APIを呼べない（記事・対話のどちらのAPIでも起きる） */
export class SessionExpiredError extends SignInRequiredError {
	override readonly name = "SessionExpiredError";

	constructor() {
		super("ログインの期限が切れています");
	}
}
