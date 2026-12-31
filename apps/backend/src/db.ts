import { Pool } from "pg";
import type { Config } from "./config.ts";

// searchPath はテストで一時スキーマに向けるために使う。
export function createPool(db: Config["db"], searchPath?: string): Pool {
  const pool = new Pool({
    ...db,
    ...(searchPath ? { options: `-c search_path=${searchPath}` } : {}),
  });
  // アイドル接続のエラーでプロセスが落ちないようにする。接続情報は出さない。
  pool.on("error", (error) => {
    console.error("Unexpected database pool error:", error.message);
  });
  return pool;
}
