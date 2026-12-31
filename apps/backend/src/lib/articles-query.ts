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

function orders(likes: string, stocks: string): Record<Sort, string> {
  return {
    newest: TIE_BREAK,
    likes: `${likes} DESC, ${TIE_BREAK}`,
    stocks: `${stocks} DESC, ${TIE_BREAK}`,
  };
}

// 内側のクエリは評価数の式で、外側のクエリは別名の列で並べる。
const INNER_ORDERS = orders(LIKES, STOCKS);
const OUTER_ORDERS = orders("likes_count", "stocks_count");

// 閉じたフェンス付きコードブロック（``` または ~~~）を、先頭の切り出し前に除く。
// regexp_replace は最短一致を保証しないため、本文には閉じフェンス以外の行だけを許し、
// 同種のブロックが複数あっても間の本文を消さないようにする。
const fencedCodeBlock = (fence: string) =>
  `(^|\\n)[ \\t]*${fence}[^\\n]*\\n(?:(?![ \\t]*${fence})[^\\n]*\\n)*[ \\t]*${fence}[^\\n]*(?=\\n|$)`;
const CONTENT_WITHOUT_CODE = ["```", "~~~"].reduce(
  (expression, fence) =>
    `regexp_replace(${expression}, '${fencedCodeBlock(fence)}', '\\1', 'g')`,
  "content",
);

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
  // 正規表現による加工は、ページに絞り込んだ後の行にだけ適用する。
  // OFFSET は安全な整数の範囲を超え得るため、BigInt で計算して文字列で渡す。
  const offset = BigInt(params.page - 1) * BigInt(PAGE_SIZE);
  return {
    listSql: `SELECT source_id, title, left(${CONTENT_WITHOUT_CODE}, ${CONTENT_HEAD_LENGTH}) AS content_head,
  url, tags, published_at, likes_count, stocks_count
FROM (
  SELECT source_id, title, content, url, tags, published_at,
    ${LIKES} AS likes_count, ${STOCKS} AS stocks_count
  FROM tech_knowledge
  ${where}
  ORDER BY ${INNER_ORDERS[params.sort]}
  LIMIT $1 OFFSET $2
) AS page
ORDER BY ${OUTER_ORDERS[params.sort]}`,
    listValues: [PAGE_SIZE, offset.toString()],
    countSql: `SELECT count(*) AS total_count FROM tech_knowledge ${where}`,
    countValues: [],
  };
}
