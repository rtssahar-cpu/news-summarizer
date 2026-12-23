import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import { calendarDateInJapan } from "./entities/calendar_date";
import { BriefPage } from "./interface_adapters/components/brief_page";
import { UnexpectedErrorGuard } from "./interface_adapters/components/unexpected_error_guard";
import { createFetchBriefChatResponder } from "./interface_adapters/gateways/fetch_brief_chat_responder";
import { createFetchSummarizedDayReader } from "./interface_adapters/gateways/fetch_summarized_day_reader";
import { createI18n } from "./interface_adapters/i18n/create_i18n";
import { readPreferredLanguage } from "./interface_adapters/i18n/language_preference";
import { createAskBriefQuestion } from "./use_cases/ask_brief_question";
import { createLoadDailyBrief } from "./use_cases/daily_brief";
import "./theme.css";

// 本番では画面と同じURLから配信される。ローカルでは Vite の proxy（vite.config.ts）が転送する
const API_BASE_URL = "/api";

const rootElement = document.getElementById("root");
if (!rootElement) {
	throw new Error("Root element not found");
}

// 組み立て（DI）はここで1回だけ行い、同じインスタンスを渡し続ける（作り直すと読み込み直すため）
const i18n = createI18n(readPreferredLanguage());
const loadDailyBrief = createLoadDailyBrief(
	// `fetch` をそのまま渡すと this が外れるため、関数で包む
	createFetchSummarizedDayReader((url, init) => fetch(url, init), API_BASE_URL),
);
const askBriefQuestion = createAskBriefQuestion(
	createFetchBriefChatResponder((url, init) => fetch(url, init), API_BASE_URL),
);
// 「今日」は開いた時点で決める（開いたまま日付が変わったら、読み込み直すと翌日へ進めるようになる）
const today = calendarDateInJapan(new Date());

createRoot(rootElement).render(
	<StrictMode>
		<I18nextProvider i18n={i18n}>
			<UnexpectedErrorGuard>
				<BriefPage
					loadDailyBrief={loadDailyBrief}
					askBriefQuestion={askBriefQuestion}
					today={today}
				/>
			</UnexpectedErrorGuard>
		</I18nextProvider>
	</StrictMode>,
);
