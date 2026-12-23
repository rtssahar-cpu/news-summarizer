/**
 * 日本語の辞書（画面の文言）。コンポーネントには文言を直接書かず、ここのキーを t() に渡して表示する。
 * 他の言語の辞書も同じキーを持つ（キーの型はこの辞書から作る。dictionary.ts）
 */
export const ja = {
	brief: {
		/** date は Intl.DateTimeFormat で作った日付（例: "12月16日(水)"） */
		heading: "{{date}} 防衛ブリーフ",
		/** ブラウザのタブの題名 */
		pageTitle: "防衛ブリーフ",
		previousDay: "前日",
		nextDay: "翌日",
		articles: "記事",
		noArticles: "この日の記事はありません",
		noCategorizedArticles: "分類に当てはまる記事はありません",
		uncategorized: "その他（{{count}}件）",
		goToToday: "今日のブリーフへ",
	},
	language: {
		label: "表示する言語",
	},
	/** 今日の要点。過去の日付でも表示するため、見出しに「今日の」は付けない */
	overview: {
		heading: "要点",
		articles: "元にした記事",
	},
	article: {
		categories: "分類",
		openOriginal: "元記事を開く",
	},
	chat: {
		heading: "AIに質問",
		open: "AIに質問",
		close: "対話欄を閉じる",
		resize: "対話欄の幅を変える",
		question: "AIへの質問",
		questionPlaceholder: "このブリーフについて質問する",
		questionTooLong:
			"質問は{{max}}文字以内にしてください（今は{{length}}文字）",
		modelLabel: "モデル",
		model: {
			haiku: "Haiku（速い・安い）",
			sonnet: "Sonnet（標準）",
			opus: "Opus（高性能・高い）",
		},
		effortLabel: "考える量",
		effort: { low: "少なめ", medium: "普通", high: "多め" },
		send: "送信",
		sendShortcut: "Ctrl+Enter（MacはCmd+Enter）でも送信できます",
		stop: "停止",
		answering: "回答中…",
		stopped: "回答を停止しました",
		retry: "再送",
		externalServiceError:
			"回答を受け取れませんでした。時間をおいてもう一度お試しください",
		internalError: "不具合のため回答を受け取れませんでした",
		invalidInputError:
			"質問を送れませんでした。質問の内容や長さを直してください",
	},
	/** 分類のキー（バックエンドの backend/app/entities/category.py）の表示名 */
	category: {
		jp_equipment_new_development: "日本の防衛装備品の新しい動き",
		contractor_mitsubishi_heavy: "三菱重工業",
		contractor_kawasaki_heavy: "川崎重工業",
		contractor_subaru: "SUBARU",
		contractor_ihi: "IHI",
		contractor_mitsubishi_electric: "三菱電機",
		contractor_nec: "NEC",
		contractor_fujitsu: "富士通",
		contractor_hitachi: "日立製作所",
		unmanned_uuv: "無人潜水機（UUV）",
		unmanned_usv: "無人水上艇（USV）",
		unmanned_ugv: "無人地上車両（UGV）",
		unmanned_uav: "無人航空機（UAV）",
		unmanned_loitering_munition: "徘徊型弾薬",
		air_defense_system: "防空システム",
		amd_iamd: "AMD・IAMD",
		standoff_missile: "スタンドオフミサイル",
		electronic_warfare: "電子戦",
		early_warning_aircraft: "早期警戒機",
		minister_statement: "防衛大臣の発言",
		three_documents: "安保3文書",
	},
	/** 記事の取得元のキー（バックエンドの各 gateway の SOURCE_NAME）の表示名 */
	source: {
		mod: "防衛省",
		mhi: "三菱重工業",
		khi: "川崎重工業",
		subaru: "SUBARU",
		ihi: "IHI",
		melco: "三菱電機",
		nec: "NEC",
		hitachi: "日立製作所",
	},
	signIn: {
		expired: "ログインの期限が切れました",
		again: "ログインし直す",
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
