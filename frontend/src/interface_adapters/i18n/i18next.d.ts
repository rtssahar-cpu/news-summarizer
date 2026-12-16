import "i18next";
import type { DEFAULT_NAMESPACE, resources } from "./create_i18n";

// t() に渡すキーを日本語の辞書から型で決め、存在しないキーを型チェックで見つける
declare module "i18next" {
	interface CustomTypeOptions {
		defaultNS: typeof DEFAULT_NAMESPACE;
		resources: (typeof resources)["ja"];
	}
}
