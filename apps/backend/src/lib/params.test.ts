import assert from "node:assert/strict";
import test from "node:test";
import { InvalidParameterError, parseArticlesParams } from "./params.ts";

const parse = (query: string) => parseArticlesParams(new URLSearchParams(query));

test("uses defaults", () => {
  assert.deepEqual(parse(""), { period: "7d", sort: "newest", page: 1 });
});

test("accepts every allowed value", () => {
  for (const period of ["24h", "7d", "all"]) {
    for (const sort of ["newest", "likes", "stocks"]) {
      assert.deepEqual(parse(`period=${period}&sort=${sort}&page=3`), {
        period,
        sort,
        page: 3,
      });
    }
  }
});

test("rejects invalid values", () => {
  const invalid = [
    "period=30d",
    "period=",
    "sort=relevance",
    "sort=likes;DROP TABLE tech_knowledge",
    "page=0",
    "page=-1",
    "page=1.5",
    "page=abc",
    "page=",
    "page=01",
    "page=9007199254740993",
    "period=24h&period=7d",
    "q=keyword",
    "tags=a",
    "ids=1",
  ];
  for (const query of invalid) {
    assert.throws(() => parse(query), InvalidParameterError, query);
  }
});
