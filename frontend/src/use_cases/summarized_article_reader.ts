import type { SummarizedArticle } from "../entities/article";
import type { CalendarDate } from "../entities/calendar_date";

/**
 * 指定した日（日本時間）に要約した記事を読み出すポート。実装は interface_adapters の gateway が持つ。
 * 並び順は読み出した順のまま使う（バックエンドが公開日時の新しい順で返す）。
 * 失敗したときは ApplicationError の分類（ExternalServiceError・InternalError）のエラーを投げる
 */
export interface SummarizedArticleReader {
	readonly readSummarizedArticles: (
		date: CalendarDate,
	) => Promise<readonly SummarizedArticle[]>;
}
