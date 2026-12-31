# フロントエンド（apps/frontend）

技術記事チェックアプリの画面。React 19 + TypeScript + Vite。記事はバックエンドのAPI（`/api`）から取得し、ブラウザーからDBへ直接接続しない。

## コマンド

```bash
pnpm --filter frontend dev     # 開発サーバー。/api を http://127.0.0.1:3001 へ転送する
pnpm --filter frontend lint
pnpm --filter frontend test    # Vitest
pnpm --filter frontend build
```

## 方針

- ルーティング: 画面は一覧の1つだけなので、ルーターのライブラリは使わず、History API（`pushState` と `popstate`）を使う小さなフック（`src/search/useSearchState.ts`）で検索条件とURLを同期する。
- データ取得: ライブラリを使わず、`fetch` と `AbortController`（`src/api/client.ts`、`src/hooks/useRemoteData.ts`）で行う。
- テスト: Vitest（jsdom）。

## 検索条件とURLクエリ

条件の確定（`commit`）でURLに履歴を1件追加し、条件を変えるとページは1ページ目に戻る。キーワードの入力中は、確定するまでURLも履歴も変えない。初期値の項目はURLに出さない。不正な値は、その項目だけ初期値に戻す。お気に入り・既読の状態はURLに含めない。

| クエリ | 内容 | 初期値 |
|---|---|---|
| `q` | キーワード（空白区切り） | なし |
| `tags` | タグ。同じキーを繰り返す（`tags=a&tags=b`） | なし |
| `period` | `24h` / `7d` / `all` | `7d` |
| `sort` | `newest` / `likes` / `stocks` / `relevance`（`q` があるときのみ） | `newest`（`q` があるときは `relevance`） |
| `page` | 1以上の整数。`q` があるときは無視する（APIが受け付けないため） | `1` |
| `unread` | `1` で「未読のみ」 | なし |
| `favorites` | `1` でお気に入り一覧 | なし |
