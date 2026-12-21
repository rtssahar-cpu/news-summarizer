import { useTranslation } from "react-i18next";
import { reloadPage } from "../hooks/reload_page";

/**
 * ログインの期限切れの案内。AIとの会話はページを開き直すと消えるため、自動では開き直さず、
 * 利用者がボタンを押すのを待つ
 */
export const SignInAgainNotice = () => {
	const { t } = useTranslation();
	return (
		<div role="alert">
			<p>{t("signIn.expired")}</p>
			<button type="button" onClick={reloadPage}>
				{t("signIn.again")}
			</button>
		</div>
	);
};
