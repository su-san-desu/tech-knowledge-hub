import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { Client } from "pg";
import type { Pool } from "pg";
import { loadConfig } from "./config.ts";
import { createPool } from "./db.ts";
import { fetchArticles } from "./lib/articles.ts";
import { parseArticlesParams } from "./lib/params.ts";

// 本番相当の public.tech_knowledge は変更せず、同じ構造の一時スキーマで検証する。
// DBに接続できない場合は、成功扱いにせずスキップする。
const schema = `test_articles_${process.pid}_${Date.now()}`;
let admin: Client | undefined;
let skipReason: string | false = false;
try {
  const config = loadConfig();
  admin = new Client(config.db);
  await admin.connect();
  const exists = await admin.query(
    "SELECT to_regclass('public.tech_knowledge') AS name",
  );
  if (!exists.rows[0].name) skipReason = "public.tech_knowledge が存在しないためスキップ";
} catch {
  skipReason = "DBに接続できないためスキップ";
  admin = undefined;
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000);
const longBody = "# 見出し\n" + "本文です。".repeat(1000);

type Row = {
  source?: string;
  id: string;
  publishedAt: Date | null;
  metadata?: object;
  content?: string;
};

const longCode = "```ts\n" + "const value = 1;\n".repeat(200) + "```";
const tildeCode = "~~~\n" + "x\n".repeat(10) + "~~~";

describe("GET /api/articles with PostgreSQL", { skip: skipReason }, () => {
  let pool: Pool;
  const list = (query: string) =>
    fetchArticles(pool, parseArticlesParams(new URLSearchParams(query)));
  const ids = async (query: string) =>
    (await list(query)).items.map((item) => item.id);

  before(async () => {
    const config = loadConfig();
    await admin!.query(`CREATE SCHEMA ${schema}`);
    await admin!.query(
      `CREATE TABLE ${schema}.tech_knowledge (LIKE public.tech_knowledge INCLUDING ALL)`,
    );
    const rows: Row[] = [
      { id: "q1", publishedAt: hoursAgo(1), metadata: { qiita_likes_count: 5, qiita_stocks_count: 1 }, content: longBody },
      { id: "q2", publishedAt: hoursAgo(2), metadata: { qiita_likes_count: 5, qiita_stocks_count: 9 } },
      { id: "q3", publishedAt: hoursAgo(72), metadata: { qiita_likes_count: 10 } },
      { id: "q4", publishedAt: hoursAgo(240), metadata: {} },
      { id: "t1", publishedAt: hoursAgo(480) },
      { id: "t2", publishedAt: hoursAgo(480) },
      { id: "q5", publishedAt: null },
      { id: "k1", publishedAt: hoursAgo(3000), content: `${longCode}\n\n本文の冒頭です\n\n${tildeCode}\n続き` },
      { id: "k2", publishedAt: hoursAgo(3001), content: "```ts\nunclosed" },
      { id: "k3", publishedAt: hoursAgo(3002), content: "前置き\n```ts\na\n```\n中の本文\n```ts\nb\n```\n後書き" },
      { source: "connpass", id: "c1", publishedAt: hoursAgo(1), metadata: { qiita_likes_count: 99 } },
    ];
    for (let i = 0; i < 25; i++) {
      rows.push({ id: `f${String(i).padStart(2, "0")}`, publishedAt: hoursAgo(1000 + i) });
    }
    for (const row of rows) {
      await admin!.query(
        `INSERT INTO ${schema}.tech_knowledge
           (source, source_id, title, content, url, tags, published_at, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
        [
          row.source ?? "qiita",
          row.id,
          `title ${row.id}`,
          row.content ?? "本文",
          `https://example.test/${row.id}`,
          ["tag"],
          row.publishedAt,
          JSON.stringify(row.metadata ?? {}),
        ],
      );
    }
    pool = createPool(config.db, schema);
  });

  after(async () => {
    await pool?.end();
    await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  });

  test("returns only qiita articles", async () => {
    const response = await list("period=all&sort=newest");
    assert.ok(!response.items.some((item) => item.id === "c1"));
    assert.equal(response.totalCount, 35);
  });

  test("filters by period on published_at", async () => {
    assert.deepEqual(await ids("period=24h"), ["q1", "q2"]);
    assert.deepEqual(await ids("period=7d"), ["q1", "q2", "q3"]);
    assert.equal((await list("")).totalCount, 3);
  });

  test("sorts with stable ties, putting NULL published_at last", async () => {
    const newest = await ids("period=all");
    assert.deepEqual(newest.slice(0, 6), ["q1", "q2", "q3", "q4", "t2", "t1"]);
    assert.equal(newest.at(-1), "f13");
    assert.equal((await ids("period=all&page=2")).at(-1), "q5");

    assert.deepEqual((await ids("period=all&sort=likes")).slice(0, 6), [
      "q3", "q1", "q2", "q4", "t2", "t1",
    ]);
    assert.deepEqual((await ids("period=all&sort=stocks")).slice(0, 6), [
      "q2", "q1", "q3", "q4", "t2", "t1",
    ]);
  });

  test("pages through every article and returns empty beyond the end", async () => {
    const first = await list("period=all&page=1");
    const second = await list("period=all&page=2");
    const third = await list("period=all&page=3");
    assert.equal(first.items.length, 20);
    assert.equal(second.items.length, 15);
    assert.deepEqual(third.items, []);
    assert.equal(third.totalCount, 35);
    const seen = [...first.items, ...second.items].map((item) => item.id);
    assert.equal(new Set(seen).size, 35);
    assert.deepEqual(await ids("period=all&page=1"), first.items.map((item) => item.id));
  });

  test("treats missing metrics as 0 and omits the full body", async () => {
    const response = await list("period=all&sort=newest");
    const byId = new Map(response.items.map((item) => [item.id, item]));
    assert.equal(byId.get("q3")?.likesCount, 10);
    assert.equal(byId.get("q3")?.stocksCount, 0);
    assert.equal(byId.get("q4")?.likesCount, 0);

    const q1 = byId.get("q1");
    assert.ok(q1 && q1.excerpt.length <= 51 && q1.excerpt.startsWith("見出し"));
    assert.ok(!JSON.stringify(response).includes(longBody.slice(0, 200)));
  });

  test("builds the excerpt after removing code blocks beyond the first 1000 characters", async () => {
    const byId = new Map(
      (await list("period=all&page=2")).items.map((item) => [item.id, item]),
    );
    assert.equal(byId.get("k1")?.excerpt, "本文の冒頭です 続き");
    assert.equal(byId.get("k2")?.excerpt, "");
    assert.equal(byId.get("k3")?.excerpt, "前置き 中の本文 後書き");
  });

  test("returns an empty page for an extremely large page number", async () => {
    const response = await list(`period=all&page=${Number.MAX_SAFE_INTEGER}`);
    assert.deepEqual(response.items, []);
    assert.equal(response.totalCount, 35);
  });
  test("returns publishedAt as null and the latest created_at", async () => {
    const response = await list("period=all&page=2");
    assert.equal(response.items.at(-1)?.publishedAt, null);
    assert.ok(response.lastUpdatedAt && !Number.isNaN(Date.parse(response.lastUpdatedAt)));
  });
});

after(async () => {
  await admin?.end();
});
