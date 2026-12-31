import assert from "node:assert/strict";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "./app.ts";
import type { Queryable } from "./lib/articles.ts";

async function withServer(
  db: Queryable,
  run: (base: string) => Promise<void>,
  logged: unknown[][] = [],
) {
  const server = http.createServer(
    createApp(db, (...args) => logged.push(args)),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// テストでは任意の形のJSONを検査する。
const readJson = async (res: Response) => (await res.json()) as any;

const emptyDb: Queryable = {
  async query(text) {
    if (text.includes("count(*)")) return { rows: [{ total_count: "0" }] };
    if (text.includes("max(created_at)")) return { rows: [{ last_updated_at: null }] };
    return { rows: [] };
  },
};

test("returns the response shape with an excerpt instead of the body", async () => {
  const body = "# 見出し\n本文".padEnd(500, "あ");
  const db: Queryable = {
    async query(text) {
      if (text.includes("count(*)")) return { rows: [{ total_count: "41" }] };
      if (text.includes("max(created_at)")) {
        return { rows: [{ last_updated_at: new Date("2027-01-01T00:00:00Z") }] };
      }
      return {
        rows: [
          {
            source_id: "abc",
            title: "タイトル",
            content_head: body,
            url: "https://qiita.com/a/items/abc",
            tags: ["Node.js"],
            published_at: new Date("2026-12-31T00:00:00Z"),
            likes_count: 3,
            stocks_count: 0,
          },
        ],
      };
    },
  };
  await withServer(db, async (base) => {
    const res = await fetch(`${base}/api/articles?page=2`);
    assert.equal(res.status, 200);
    const json = await readJson(res);
    assert.equal(json.page, 2);
    assert.equal(json.pageSize, 20);
    assert.equal(json.totalCount, 41);
    assert.equal(json.lastUpdatedAt, "2027-01-01T00:00:00.000Z");
    assert.equal(json.items.length, 1);
    assert.deepEqual(Object.keys(json.items[0]).sort(), [
      "excerpt", "id", "likesCount", "publishedAt", "stocksCount", "tags", "title", "url",
    ]);
    assert.equal(json.items[0].id, "abc");
    assert.equal(json.items[0].publishedAt, "2026-12-31T00:00:00.000Z");
    assert.ok(json.items[0].excerpt.length <= 51);
    assert.ok(!JSON.stringify(json).includes(body));
  });
});

test("returns 400 for invalid parameters without touching the database", async () => {
  let called = false;
  const db: Queryable = {
    async query() {
      called = true;
      return { rows: [] };
    },
  };
  await withServer(db, async (base) => {
    const res = await fetch(`${base}/api/articles?sort=%27%3B%20DROP%20TABLE`);
    assert.equal(res.status, 400);
    const json = await readJson(res);
    assert.equal(json.error.code, "invalid_parameter");
    assert.equal(called, false);
  });
});

test("returns 404 for unknown paths and 405 for other methods", async () => {
  await withServer(emptyDb, async (base) => {
    const notFound = await fetch(`${base}/api/unknown`);
    assert.equal(notFound.status, 404);
    assert.equal((await readJson(notFound)).error.code, "not_found");

    const notAllowed = await fetch(`${base}/api/articles`, { method: "POST" });
    assert.equal(notAllowed.status, 405);
    assert.equal(notAllowed.headers.get("allow"), "GET");
  });
});

test("returns 500 without leaking database details", async () => {
  const logged: unknown[][] = [];
  const db: Queryable = {
    async query() {
      throw new Error("password authentication failed for user secret_user: SELECT");
    },
  };
  await withServer(
    db,
    async (base) => {
      const res = await fetch(`${base}/api/articles`);
      assert.equal(res.status, 500);
      const text = await res.text();
      assert.doesNotMatch(text, /secret_user|SELECT|password/);
      assert.equal(JSON.parse(text).error.code, "internal_error");
    },
    logged,
  );
  assert.equal(logged.length, 1);
});
