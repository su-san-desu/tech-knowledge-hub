import { PERIODS, SORTS } from "./params.ts";
import type { ArticlesParams, Period, Sort } from "./params.ts";

export const PAGE_SIZE = 20;
// 本文は全文を転送せず、冒頭の抜粋に必要な分だけ取得する。
export const CONTENT_HEAD_LENGTH = 1000;

// period と sort は検証済みの値から固定の文字列を選ぶ。ユーザー入力をSQLに連結しない。
const PERIOD_CONDITIONS: Record<Period, string> = {
  "24h": "AND published_at >= now() - interval '24 hours'",
  "7d": "AND published_at >= now() - interval '7 days'",
  all: "",
};

const LIKES = "COALESCE((metadata->>'qiita_likes_count')::int, 0)";
const STOCKS = "COALESCE((metadata->>'qiita_stocks_count')::int, 0)";
const TIE_BREAK = "published_at DESC NULLS LAST, source_id DESC";

const ORDERS: Record<Sort, string> = {
  newest: TIE_BREAK,
  likes: `${LIKES} DESC, ${TIE_BREAK}`,
  stocks: `${STOCKS} DESC, ${TIE_BREAK}`,
};

export type ArticlesQuery = {
  listSql: string;
  listValues: unknown[];
  countSql: string;
  countValues: unknown[];
};

export const LAST_UPDATED_SQL =
  "SELECT max(created_at) AS last_updated_at FROM tech_knowledge WHERE source = 'qiita'";

export function buildArticlesQuery(params: ArticlesParams): ArticlesQuery {
  if (!PERIODS.includes(params.period) || !SORTS.includes(params.sort)) {
    throw new Error("Unsupported period or sort");
  }
  const where = `WHERE source = 'qiita' ${PERIOD_CONDITIONS[params.period]}`;
  return {
    listSql: `SELECT source_id, title, left(content, ${CONTENT_HEAD_LENGTH}) AS content_head, url, tags, published_at,
  ${LIKES} AS likes_count, ${STOCKS} AS stocks_count
FROM tech_knowledge
${where}
ORDER BY ${ORDERS[params.sort]}
LIMIT $1 OFFSET $2`,
    listValues: [PAGE_SIZE, (params.page - 1) * PAGE_SIZE],
    countSql: `SELECT count(*) AS total_count FROM tech_knowledge ${where}`,
    countValues: [],
  };
}
