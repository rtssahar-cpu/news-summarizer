import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import {
	Group,
	Panel,
	Separator,
	useDefaultLayout,
} from "react-resizable-panels";
import { safeLocalStorage } from "../hooks/safe_local_storage";
import { useIsChatPanelOpen } from "../hooks/use_is_chat_panel_open";
import { AppBar } from "./app_bar";
import askButtonStyles from "./ask_button.module.css";
import buttonStyles from "./pill_button.module.css";
import styles from "./wide_brief_layout.module.css";

type WideBriefLayoutProps = {
	readonly brief: ReactNode;
	/** 対話欄。記事の読み込み中は null を渡すと、列の場所だけを空けておく */
	readonly chat: ReactNode;
	/** 質問できない日（記事が0件・読み込みの失敗）は false。対話欄の列も開閉のボタンも出さない */
	readonly hasChatColumn: boolean;
};

/**
 * PCのレイアウト。ブリーフと対話欄を横に並べ、別々にスクロールする。境界のドラッグかキーボードで幅を変えられる。
 * 閉じても書きかけの質問が消えないよう、対話欄は取り除かずに隠す
 */
export const WideBriefLayout = ({
	brief,
	chat,
	hasChatColumn,
}: WideBriefLayoutProps) => {
	const { t } = useTranslation();
	const chatColumnId = useId();
	const { isOpen, setIsOpen } = useIsChatPanelOpen();
	const savedWidths = useDefaultLayout({
		id: "brief",
		storage: safeLocalStorage,
		onlySaveAfterUserInteractions: true,
	});
	const isChatHidden = !(hasChatColumn && isOpen);

	return (
		<div className={styles.layout}>
			<AppBar>
				{hasChatColumn && (
					<button
						type="button"
						className={isOpen ? buttonStyles.outlined : askButtonStyles.ask}
						aria-expanded={isOpen}
						aria-controls={chatColumnId}
						onClick={() => setIsOpen(!isOpen)}
					>
						{t(isOpen ? "chat.close" : "chat.open")}
					</button>
				)}
			</AppBar>
			<Group
				className={styles.columns}
				defaultLayout={savedWidths.defaultLayout}
				onLayoutChanged={savedWidths.onLayoutChanged}
				disabled={isChatHidden}
			>
				<Panel id="brief" minSize="320px">
					{brief}
				</Panel>
				<Separator
					className={styles.separator}
					aria-label={t("chat.resize")}
					hidden={isChatHidden}
				/>
				<Panel
					id="chat"
					defaultSize="35%"
					minSize="280px"
					hidden={isChatHidden}
				>
					<div id={chatColumnId} className={styles.chat}>
						{chat}
					</div>
				</Panel>
			</Group>
		</div>
	);
};
