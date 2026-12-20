import type { SummarizedArticle } from "../entities/article";
import type { CalendarDate } from "../entities/calendar_date";
import type { DailyOverview } from "../entities/daily_overview";

/** 1日分の記事と今日の要点 */
export type SummarizedDay = {
	/** 並び順は読み出した順のまま使う（バックエンドが公開日時の新しい順で返す） */
	readonly articles: readonly SummarizedArticle[];
	/** 要点がない日（導入前の日付・作れなかった日）は null */
	readonly overview: DailyOverview | null;
};

/**
 * 指定した日（日本時間）に要約した記事と、その日の要点を読み出すポート。実装は interface_adapters の gateway が持つ。
 * 失敗したときは ApplicationError の分類（ExternalServiceError・InternalError）のエラーを投げる
 */
export interface SummarizedDayReader {
	readonly readSummarizedDay: (date: CalendarDate) => Promise<SummarizedDay>;
}
