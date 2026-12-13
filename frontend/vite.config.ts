import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// 画面からの /api への通信をバックエンドへ転送する（CORSなしで動かすため）。
// 本番のAPIで確認するときは API_PROXY_TARGET に本番のURLを指定する（README.md 参照）
const apiProxyTarget = process.env.API_PROXY_TARGET ?? "http://backend:8000";

// https://vite.dev/config/
export default defineConfig({
	plugins: [react()],
	server: {
		proxy: {
			"/api": {
				target: apiProxyTarget,
				// 本番（Azure Container Apps）は Host ヘッダーで振り分けるため、転送先のホスト名に書き換える
				changeOrigin: true,
				rewrite: (path) => path.replace(/^\/api/, ""),
			},
		},
	},
	test: {
		projects: [
			{
				// entities・use_cases・gateway はブラウザの機能を使わないため node で実行する
				extends: true,
				test: {
					name: "node",
					environment: "node",
					include: ["src/**/*.test.ts"],
				},
			},
			{
				// フック・コンポーネント（React を使うテスト）は jsdom で実行する
				extends: true,
				test: {
					name: "jsdom",
					environment: "jsdom",
					include: ["src/**/*.test.tsx"],
					setupFiles: ["src/test_setup_jsdom.ts"],
				},
			},
		],
	},
});
