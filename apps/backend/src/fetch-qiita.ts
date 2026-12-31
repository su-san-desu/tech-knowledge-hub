import * as dotenv from "dotenv";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

type QiitaItem = {
  id: string;
  title: string;
  body: string;
  url: string;
  user: { name: string | null };
  tags: { name: string }[];
  created_at: string;
  likes_count: number;
  stocks_count: number;
};

const searchQueries = [
  "tag:Backend,API,Node.js,Go",
  "tag:ClaudeCode,GitHubCopilot,Cursor",
  "title:AI駆動開発",
  "tag:PostgreSQL,Database,SQL",
];

function isQiitaItem(value: unknown): value is QiitaItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  if (typeof item.user !== "object" || item.user === null) return false;
  const user = item.user as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.body === "string" &&
    typeof item.url === "string" &&
    (typeof user.name === "string" || user.name === null) &&
    Array.isArray(item.tags) &&
    item.tags.every(
      (tag: unknown) =>
        typeof tag === "object" &&
        tag !== null &&
        typeof (tag as Record<string, unknown>).name === "string",
    ) &&
    typeof item.created_at === "string" &&
    typeof item.likes_count === "number" &&
    Number.isSafeInteger(item.likes_count) &&
    item.likes_count >= 0 &&
    typeof item.stocks_count === "number" &&
    Number.isSafeInteger(item.stocks_count) &&
    item.stocks_count >= 0
  );
}

export async function fetchQiitaItems(token: string): Promise<QiitaItem[]> {
  const now = Date.now();
  const dateDaysAgo = (days: number) =>
    new Date(now - days * 86400000).toISOString().split("T")[0];
  const windows = [
    `created:>=${dateDaysAgo(7)}`,
    `created:>=${dateDaysAgo(30)} stocks:>5`,
  ];
  const items = new Map<string, QiitaItem>();

  for (const searchQuery of searchQueries) {
    for (const window of windows) {
      for (let page = 1; page <= 100; page++) {
        const params = new URLSearchParams({
          page: String(page),
          per_page: "100",
          query: `${searchQuery} ${window}`,
        });
        const response = await fetch(
          `https://qiita.com/api/v2/items?${params}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!response.ok) {
          throw new Error(`Qiita API request failed: HTTP ${response.status}`);
        }

        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.every(isQiitaItem)) {
          throw new Error("Qiita API returned an unexpected response");
        }
        for (const item of data) items.set(item.id, item);

        const link = response.headers.get("link");
        const hasNext = link?.split(",").some((part) =>
          /;\s*rel\s*=\s*"?next"?\s*$/i.test(part),
        );
        if (!hasNext) break;
        if (page === 100) {
          throw new Error(
            `Qiita API page limit reached for query: ${searchQuery} ${window}`,
          );
        }
      }
    }
  }
  return [...items.values()];
}

export async function saveQiitaItems(
  client: Client,
  items: QiitaItem[],
): Promise<number> {
  let processed = 0;
  await client.query("BEGIN");
  try {
    for (const item of items) {
      const result = await client.query(
        `INSERT INTO tech_knowledge
          (source, source_id, title, content, url, author_name, tags, published_at, metadata)
         VALUES ('qiita', $1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         ON CONFLICT (source, source_id) DO UPDATE
         SET metadata = tech_knowledge.metadata || EXCLUDED.metadata
         WHERE jsonb_typeof(tech_knowledge.metadata) = 'object'`,
        [
          item.id,
          item.title,
          item.body.replace(/\n/g, " "),
          item.url,
          item.user.name,
          item.tags.map((tag) => tag.name),
          item.created_at,
          JSON.stringify({
            qiita_likes_count: item.likes_count,
            qiita_stocks_count: item.stocks_count,
          }),
        ],
      );
      if (result.rowCount !== 1) {
        throw new Error(
          "Qiita article could not be saved; existing metadata must be a JSON object",
        );
      }
      processed++;
    }
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Failed to roll back the transaction:", rollbackError);
    }
    throw error;
  }
  return processed;
}

export async function main(): Promise<void> {
  if (
    !process.env.DB_USER ||
    !process.env.DB_PASSWORD ||
    !process.env.DB_NAME ||
    !process.env.QIITA_TOKEN
  ) {
    const result = dotenv.config({
      path: path.resolve(import.meta.dirname, "../../../.env"),
      quiet: true,
    });
    if (result.error) throw result.error;
  }
  const { DB_USER, DB_PASSWORD, DB_NAME, QIITA_TOKEN } = process.env;
  if (!DB_USER || !DB_PASSWORD || !DB_NAME || !QIITA_TOKEN) {
    throw new Error("DB_USER, DB_PASSWORD, DB_NAME and QIITA_TOKEN are required");
  }

  const items = await fetchQiitaItems(QIITA_TOKEN);
  const client = new Client({
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    host: "localhost",
    port: 5433,
  });
  try {
    await client.connect();
    const processed = await saveQiitaItems(client, items);
    console.log(
      `Saved or refreshed metrics for ${processed} unique Qiita articles`,
    );
  } finally {
    await client.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error("Failed to fetch or save Qiita articles:", error);
    process.exitCode = 1;
  });
}
