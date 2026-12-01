import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const rootElement = document.getElementById("root");
if (!rootElement) {
	throw new Error("Root element not found");
}

// 画面のコンポーネントはロードマップ6で作り、7でここに組み立てる
createRoot(rootElement).render(
	<StrictMode>
		<main />
	</StrictMode>,
);
