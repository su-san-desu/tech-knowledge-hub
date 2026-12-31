import assert from "node:assert/strict";
import test from "node:test";
import { saveQiitaItems } from "./fetch-qiita.ts";

test("preserves Markdown when saving an article", async () => {
  const body = "# Title\n\n- item\n\n```ts\nconst value = 1;\n```";
  let savedContent;
  const client = {
    async query(sql, params) {
      if (params) {
        savedContent = params[2];
        return { rowCount: 1 };
      }
      return {};
    },
  };

  await saveQiitaItems(client, [
    {
      id: "article-id",
      title: "Title",
      body,
      url: "https://example.test/article",
      user: { name: null },
      tags: [],
      created_at: "2026-01-01T00:00:00Z",
      likes_count: 1,
      stocks_count: 1,
    },
  ]);

  assert.equal(savedContent, body);
});
