import { Component, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useHasUnhandledRejection } from "../hooks/use_has_unhandled_rejection";
import styles from "./brief_status.module.css";

type AppErrorBoundaryProps = {
	readonly children: ReactNode;
	readonly fallback: ReactNode;
};

type AppErrorBoundaryState = { readonly hasError: boolean };

/**
 * 描画中に投げられたエラー（ApplicationError 以外の不具合）を受け止める。
 * Error Boundary は React の仕様でクラスでしか書けないため、ここだけクラスを使う。
 * エラーの内容は React が console に出すため、ここでは出さない
 */
class AppErrorBoundary extends Component<
	AppErrorBoundaryProps,
	AppErrorBoundaryState
> {
	override state: AppErrorBoundaryState = { hasError: false };

	static getDerivedStateFromError(): AppErrorBoundaryState {
		return { hasError: true };
	}

	override render() {
		return this.state.hasError ? this.props.fallback : this.props.children;
	}
}

const UnexpectedErrorMessage = () => {
	const { t } = useTranslation();
	return (
		<p role="alert" className={styles.status}>
			{t("status.unexpectedError")}
		</p>
	);
};

/**
 * アプリの一番外側の受け皿。予想していないエラー（描画中のエラーと unhandledrejection）が起きたら、
 * 画面全体を「不具合が起きました」に置き換える。I18nextProvider の内側に置くこと
 */
export const UnexpectedErrorGuard = ({
	children,
}: {
	readonly children: ReactNode;
}) => {
	const hasUnhandledRejection = useHasUnhandledRejection();
	if (hasUnhandledRejection) {
		return <UnexpectedErrorMessage />;
	}
	return (
		<AppErrorBoundary fallback={<UnexpectedErrorMessage />}>
			{children}
		</AppErrorBoundary>
	);
};
