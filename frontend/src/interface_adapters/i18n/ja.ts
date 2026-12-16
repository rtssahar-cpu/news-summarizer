/**
 * 日本語の辞書（画面の文言）。コンポーネントには文言を直接書かず、ここのキーを t() に渡して表示する。
 * 英語・ヘブライ語の辞書は段階3で同じ形で追加する（キーの型はこの辞書から作る）
 */
export const ja = {
	brief: {
		/** date は Intl.DateTimeFormat で作った日付（例: "12月16日（水）"） */
		heading: "{{date}} 防衛ブリーフ",
		previousDay: "前日",
		nextDay: "翌日",
		noArticles: "この日の記事はありません",
		uncategorized: "その他（{{count}}件）",
	},
	article: {
		categories: "分類",
		source: "ソース",
		openOriginal: "元記事を開く",
	},
	status: {
		loading: "読み込み中…",
		reload: "再読み込み",
		externalServiceError:
			"記事を読み込めませんでした。時間をおいて再読み込みしてください",
		internalError: "不具合のため記事を表示できません",
		invalidInputError: "日付の指定が正しくありません",
		unexpectedError: "不具合が起きました。ページを読み込み直してください",
	},
} as const;
