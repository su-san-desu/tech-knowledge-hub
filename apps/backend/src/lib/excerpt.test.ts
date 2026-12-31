import assert from "node:assert/strict";
import test from "node:test";
import { createExcerpt } from "./excerpt.ts";

test("strips Markdown syntax into plain text", () => {
  const markdown = [
    "# 見出し",
    "",
    "**太字**と`code`と[リンク](https://example.test)",
    "> 引用",
    "- 項目1",
    "1. 項目2",
    "![図](https://example.test/a.png)",
    "<div>HTML</div>",
  ].join("\n");
  assert.equal(
    createExcerpt(markdown, 100),
    "見出し 太字とcodeとリンク 引用 項目1 項目2 HTML",
  );
});

test("drops fenced code blocks, including unclosed ones", () => {
  assert.equal(createExcerpt("前\n```ts\nconst a = 1;\n```\n後", 100), "前 後");
  assert.equal(createExcerpt("前\n```\nconst a = 1;\nconst b = 2;", 100), "前");
  assert.equal(createExcerpt("```\ncode only\n```", 100), "");
});

test("collapses newlines and whitespace", () => {
  assert.equal(createExcerpt("a\n\n  b\r\nc\t\td", 100), "a b c d");
});

test("returns an empty string for empty content", () => {
  assert.equal(createExcerpt(null), "");
  assert.equal(createExcerpt(""), "");
});

test("truncates to 50 characters with an ellipsis", () => {
  const long = "あ".repeat(80);
  assert.equal(createExcerpt(long), "あ".repeat(50) + "…");
  assert.equal(createExcerpt("あ".repeat(50)), "あ".repeat(50));
});

test("does not split surrogate pairs or emoji sequences", () => {
  assert.equal(createExcerpt("😀".repeat(60)), "😀".repeat(50) + "…");
  const family = "👨‍👩‍👧";
  assert.equal(createExcerpt(family.repeat(60)), family.repeat(50) + "…");
});
