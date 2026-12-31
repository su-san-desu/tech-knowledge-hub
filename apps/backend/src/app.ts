import type { RequestListener } from "node:http";
import { fetchArticles } from "./lib/articles.ts";
import type { Queryable } from "./lib/articles.ts";
import { sendError, sendJson } from "./lib/http.ts";
import { InvalidParameterError, parseArticlesParams } from "./lib/params.ts";

export function createApp(
  db: Queryable,
  logError: (...args: unknown[]) => void = console.error,
): RequestListener {
  return async (req, res) => {
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://127.0.0.1");
    } catch {
      sendError(res, 400, "invalid_request", "リクエストURLが不正です");
      return;
    }

    if (url.pathname !== "/api/articles") {
      sendError(res, 404, "not_found", "見つかりません");
      return;
    }
    if (req.method !== "GET") {
      sendError(res, 405, "method_not_allowed", "GETのみ利用できます", {
        Allow: "GET",
      });
      return;
    }

    try {
      const params = parseArticlesParams(url.searchParams);
      sendJson(res, 200, await fetchArticles(db, params));
    } catch (error) {
      if (error instanceof InvalidParameterError) {
        sendError(res, 400, "invalid_parameter", error.message);
        return;
      }
      // 詳細はサーバーのログにのみ残し、レスポンスには含めない。
      logError("Failed to handle GET /api/articles:", error);
      sendError(res, 500, "internal_error", "サーバーでエラーが発生しました");
    }
  };
}
