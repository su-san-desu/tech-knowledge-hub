import assert from "node:assert/strict";
import test from "node:test";
import { PAGE_SIZE, buildArticlesQuery } from "./articles-query.ts";
import { PERIODS, SORTS } from "./params.ts";

test("always restricts to qiita and never embeds user values", () => {
  for (const period of PERIODS) {
    for (const sort of SORTS) {
      const query = buildArticlesQuery({ period, sort, page: 3 });
      assert.match(query.listSql, /WHERE source = 'qiita'/);
      assert.match(query.countSql, /WHERE source = 'qiita'/);
      assert.deepEqual(query.listValues, [PAGE_SIZE, String(2 * PAGE_SIZE)]);
    }
  }
});

test("passes an exact OFFSET even beyond the safe integer range", () => {
  const query = buildArticlesQuery({
    period: "all",
    sort: "newest",
    page: Number.MAX_SAFE_INTEGER,
  });
  assert.equal(
    query.listValues[1],
    (BigInt(Number.MAX_SAFE_INTEGER - 1) * BigInt(PAGE_SIZE)).toString(),
  );
});

test("applies the period to published_at", () => {
  const sql = (period: "24h" | "7d" | "all") =>
    buildArticlesQuery({ period, sort: "newest", page: 1 }).listSql;
  assert.match(sql("24h"), /published_at >= now\(\) - interval '24 hours'/);
  assert.match(sql("7d"), /published_at >= now\(\) - interval '7 days'/);
  assert.doesNotMatch(sql("all"), /interval/);
});

test("orders by the metric, then published_at and source_id", () => {
  const orders = (sort: "newest" | "likes" | "stocks") =>
    [
      ...buildArticlesQuery({ period: "all", sort, page: 1 }).listSql.matchAll(
        /ORDER BY (.*)/g,
      ),
    ].map((match) => match[1]);
  const tie = "published_at DESC NULLS LAST, source_id DESC";
  assert.deepEqual(orders("newest"), [tie, tie]);
  const [inner, outer] = orders("likes");
  assert.match(inner, /^COALESCE\(.*qiita_likes_count.*, 0\) DESC, /);
  assert.equal(outer, `likes_count DESC, ${tie}`);
  assert.equal(orders("stocks")[1], `stocks_count DESC, ${tie}`);
});

test("rejects values outside the allowed lists", () => {
  assert.throws(() =>
    buildArticlesQuery({ period: "1y" as never, sort: "newest", page: 1 }),
  );
  assert.throws(() =>
    buildArticlesQuery({ period: "all", sort: "id; DROP" as never, page: 1 }),
  );
});
