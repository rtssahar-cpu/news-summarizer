import { type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AppBar } from "./app_bar";
import styles from "./narrow_brief_layout.module.css";

type NarrowBriefLayoutProps = {
	readonly brief: ReactNode;
	/** 対話欄。記事の読み込み中・質問できない日は null を渡す（開くボタンも出さない） */
	readonly chat: ReactNode;
};

/**
 * スマホのレイアウト。ブリーフを全幅で表示し、右下のボタンで対話欄を全画面で開く。毎回閉じた状態から始める。
 * dialog は閉じても中身を取り除かないため、書きかけの質問は残る
 */
export const NarrowBriefLayout = ({ brief, chat }: NarrowBriefLayoutProps) => {
	const { t } = useTranslation();
	// 開閉は dialog 自身が持つ（Esc など、ブラウザの操作でも閉じるため）
	const dialogRef = useRef<HTMLDialogElement>(null);

	return (
		<>
			<AppBar />
			{brief}
			{chat !== null && (
				<>
					<div className={styles.openButtonSpace}>
						<button
							type="button"
							className={styles.openButton}
							aria-haspopup="dialog"
							onClick={() => dialogRef.current?.showModal()}
						>
							{t("chat.open")}
						</button>
					</div>
					<dialog
						ref={dialogRef}
						className={styles.dialog}
						aria-label={t("chat.heading")}
					>
						<div className={styles.closeBar}>
							<button type="button" onClick={() => dialogRef.current?.close()}>
								{t("chat.close")}
							</button>
						</div>
						{chat}
					</dialog>
				</>
			)}
		</>
	);
};
