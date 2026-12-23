import { useTranslation } from "react-i18next";
import {
	type ApplicationError,
	ExternalServiceError,
	InvalidInputError,
	SignInRequiredError,
} from "../../entities/application_error";
import type { DailyBriefState } from "../hooks/use_daily_brief";
import { BriefArticleList } from "./brief_article_list";
import { BriefOverview } from "./brief_overview";
import styles from "./brief_status.module.css";
import { SignInAgainNotice } from "./sign_in_again_notice";

type BriefContentProps = {
	readonly state: DailyBriefState;
	/** エラーのときの「再読み込み」ボタンで呼ぶ（useDailyBrief の reload） */
	readonly onReload: () => void;
};

type ErrorMessageKey =
	| "status.externalServiceError"
	| "status.internalError"
	| "status.invalidInputError";

/** エラーの分類（誰が何をすべきか）から文言を決める。分類に当てはまらないものは不具合として扱う */
const toErrorMessageKey = (error: ApplicationError): ErrorMessageKey => {
	if (error instanceof ExternalServiceError) {
		return "status.externalServiceError";
	}
	if (error instanceof InvalidInputError) {
		return "status.invalidInputError";
	}
	return "status.internalError";
};

/**
 * ブリーフの本体（見出しの下の部分）。読み込み中・エラー・読み込み済みで表示を分ける。
 * 再読み込みのボタンは、時間をおけば直る見込みのある外部のエラーのときだけ出す
 */
export const BriefContent = ({ state, onReload }: BriefContentProps) => {
	const { t } = useTranslation();

	switch (state.status) {
		case "loading":
			return (
				<p role="status" className={styles.status}>
					{t("status.loading")}
				</p>
			);
		case "error":
			if (state.error instanceof SignInRequiredError) {
				return (
					<div className={styles.status}>
						<SignInAgainNotice />
					</div>
				);
			}
			return (
				<div role="alert" className={styles.status}>
					<p>{t(toErrorMessageKey(state.error))}</p>
					{state.error instanceof ExternalServiceError && (
						<button type="button" onClick={onReload}>
							{t("status.reload")}
						</button>
					)}
				</div>
			);
		case "loaded":
			return (
				<>
					{state.brief.overview && (
						<BriefOverview overview={state.brief.overview} />
					)}
					<BriefArticleList brief={state.brief} />
				</>
			);
	}
};
