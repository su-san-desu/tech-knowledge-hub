import { PAGE_SIZE, buildArticlesQuery, LAST_UPDATED_SQL } from "./articles-query.ts";
import { createExcerpt } from "./excerpt.ts";
import type { ArticlesParams } from "./params.ts";

export type Queryable = {
  query(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
};

export type Article = {
  id: string;
  title: string;
  excerpt: string;
  url: string;
  tags: string[];
  publishedAt: string | null;
  likesCount: number;
  stocksCount: number;
};

export type ArticlesResponse = {
  items: Article[];
  page: number;
  pageSize: number;
  totalCount: number;
  lastUpdatedAt: string | null;
};

function toIso(value: unknown): string | null {
  return value instanceof Date ? value.toISOString() : null;
}

function toArticle(row: Record<string, unknown>): Article {
  return {
    id: String(row.source_id),
    title: String(row.title),
    excerpt: createExcerpt(row.content_head as string | null),
    url: String(row.url),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    publishedAt: toIso(row.published_at),
    likesCount: Number(row.likes_count),
    stocksCount: Number(row.stocks_count),
  };
}

export async function fetchArticles(
  db: Queryable,
  params: ArticlesParams,
): Promise<ArticlesResponse> {
  const query = buildArticlesQuery(params);
  const [list, count, updated] = await Promise.all([
    db.query(query.listSql, query.listValues),
    db.query(query.countSql, query.countValues),
    db.query(LAST_UPDATED_SQL),
  ]);
  return {
    items: list.rows.map(toArticle),
    page: params.page,
    pageSize: PAGE_SIZE,
    totalCount: Number(count.rows[0]?.total_count ?? 0),
    lastUpdatedAt: toIso(updated.rows[0]?.last_updated_at),
  };
}
