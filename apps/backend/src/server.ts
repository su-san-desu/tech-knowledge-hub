import * as http from "node:http";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createPool } from "./db.ts";

// 公開前の開発中は、ローカルからのみ接続できるよう待ち受けを固定する。
export const LISTEN_HOST = "127.0.0.1";

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config.db);
  const server = http.createServer(createApp(pool));

  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    server.close(() => {
      pool.end().catch((error: unknown) => {
        console.error("Failed to close the database pool:", error);
      });
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  server.listen(config.apiPort, LISTEN_HOST, () => {
    console.log(`API server listening on http://${LISTEN_HOST}:${config.apiPort}`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error("Failed to start the API server:", error);
    process.exitCode = 1;
  });
}
