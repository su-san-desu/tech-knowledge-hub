import * as dotenv from "dotenv";
import * as path from "node:path";

export type Config = {
  db: {
    user: string;
    password: string;
    database: string;
    host: string;
    port: number;
  };
  apiPort: number;
};

function parsePort(name: string, value: string | undefined, fallback: number) {
  if (value === undefined || value === "") return fallback;
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535`);
  }
  return port;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (!env.DB_USER || !env.DB_PASSWORD || !env.DB_NAME) {
    const result = dotenv.config({
      path: path.resolve(import.meta.dirname, "../../../.env"),
      processEnv: env,
      quiet: true,
    });
    if (result.error) throw result.error;
  }
  const { DB_USER, DB_PASSWORD, DB_NAME } = env;
  if (!DB_USER || !DB_PASSWORD || !DB_NAME) {
    throw new Error("DB_USER, DB_PASSWORD and DB_NAME are required");
  }
  return {
    db: {
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      host: env.DB_HOST || "localhost",
      port: parsePort("DB_PORT", env.DB_PORT, 5433),
    },
    apiPort: parsePort("API_PORT", env.API_PORT, 3001),
  };
}
