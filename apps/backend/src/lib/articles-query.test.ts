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
      assert.deepEqual(query.listValues, [PAGE_SIZE, 2 * PAGE_SIZE]);
    }
  }
});

test("applies the period to published_at", () => {
  const sql = (period: "24h" | "7d" | "all") =>
    buildArticlesQuery({ period, sort: "newest", page: 1 }).listSql;
  assert.match(sql("24h"), /published_at >= now\(\) - interval '24 hours'/);
  assert.match(sql("7d"), /published_at >= now\(\) - interval '7 days'/);
  assert.doesNotMatch(sql("all"), /interval/);
});

test("orders by the metric, then published_at and source_id", () => {
  const order = (sort: "newest" | "likes" | "stocks") =>
    /ORDER BY (.*)\n/.exec(
      buildArticlesQuery({ period: "all", sort, page: 1 }).listSql,
    )?.[1];
  const tie = "published_at DESC NULLS LAST, source_id DESC";
  assert.equal(order("newest"), tie);
  assert.match(order("likes") ?? "", /^COALESCE\(.*qiita_likes_count.*, 0\) DESC, /);
  assert.match(order("stocks") ?? "", /^COALESCE\(.*qiita_stocks_count.*, 0\) DESC, /);
  assert.ok(order("likes")?.endsWith(tie));
});

test("rejects values outside the allowed lists", () => {
  assert.throws(() =>
    buildArticlesQuery({ period: "1y" as never, sort: "newest", page: 1 }),
  );
  assert.throws(() =>
    buildArticlesQuery({ period: "all", sort: "id; DROP" as never, page: 1 }),
  );
});
