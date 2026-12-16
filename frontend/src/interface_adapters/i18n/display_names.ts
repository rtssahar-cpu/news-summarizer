import type { TFunction } from "i18next";
import type { CategoryKey } from "../../entities/article";

/**
 * 分類のキーの表示名。辞書にないキー（バックエンドで分類が増えた場合など）はキーをそのまま返し、
 * 画面を壊さずに表示する
 */
export const translateCategory = (
	t: TFunction,
	categoryKey: CategoryKey,
): string => t(`category.${categoryKey}`, { defaultValue: categoryKey });

/** 記事の取得元のキーの表示名。辞書にないキーはキーをそのまま返す */
export const translateSource = (t: TFunction, sourceKey: string): string =>
	t(`source.${sourceKey}`, { defaultValue: sourceKey });
