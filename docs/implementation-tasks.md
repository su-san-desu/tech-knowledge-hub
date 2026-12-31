# 実装タスク一覧

技術記事チェックアプリの初期実装を、1回の作業（1ブランチ・1PR）で完結する9個のタスクに分けたもの。
元の仕様は `SPEC.md`、詳細な要件と受け入れ条件は各Issueの本文を正とする。
本書は、Issueの要点に加えて、**現在のコードの調査結果に基づく実装手順・変更対象・テスト観点**をまとめる。

- 実装は、本書の内容を確認してから着手する。
- 本書の「推奨」は、現時点の案である。変更する場合は、該当タスクのPRで本書も更新する。

## 1. タスクと順序

| # | Issue | 内容 | ブランチ | 依存 |
|---|---|---|---|---|
| B1 | [#24](https://github.com/su-san-desu/tech-knowledge-hub/issues/24) | バックエンド基盤と記事一覧API | `feature/24_add-articles-api` | なし |
| F1 | [#25](https://github.com/su-san-desu/tech-knowledge-hub/issues/25) | フロント基盤・URL同期 | `feature/25_add-frontend-foundation` | B1のAPI契約 |
| B2 | [#26](https://github.com/su-san-desu/tech-knowledge-hub/issues/26) | タグAND絞り込み・タグ件数API | `feature/26_add-tag-filter-api` | B1 |
| B3 | [#27](https://github.com/su-san-desu/tech-knowledge-hub/issues/27) | キーワード検索 | `feature/27_add-keyword-search` | B1、B2 |
| B4 | [#28](https://github.com/su-san-desu/tech-knowledge-hub/issues/28) | お気に入り記事取得API | `feature/28_add-favorites-fetch-api` | B1 |
| F2 | [#29](https://github.com/su-san-desu/tech-knowledge-hub/issues/29) | 一覧画面・ページ送り | `feature/29_add-article-list-ui` | B1、F1 |
| F3 | [#30](https://github.com/su-san-desu/tech-knowledge-hub/issues/30) | タグ・検索UI | `feature/30_add-tag-search-ui` | B2、B3、F2 |
| F4 | [#31](https://github.com/su-san-desu/tech-knowledge-hub/issues/31) | お気に入り・既読 | `feature/31_add-favorites-read-state` | B4、F2 |
| F5 | [#32](https://github.com/su-san-desu/tech-knowledge-hub/issues/32) | 仕上げ・文書化 | `feature/32_finalize-initial-release` | F3、F4 |

依存関係（矢印は「依存先 → 依存元」）:

- B1 → B2、B4、F1
- B1 + B2 → B3
- B1 + F1 → F2
- B2 + B3 + F2 → F3
- B4 + F2 → F4
- F3 + F4 → F5

- 推奨順: B1 → （B2、B4、F1を並行）→ B3 → F2 → （F3、F4を並行）→ F5。
- 各ブランチは `origin/main` から作成済みで、他のタスクの変更を含まない。
  **依存先のPRが `main` にマージされた後で、最新の `main` に更新してから着手する。**
  依存先が未マージの状態で先に進む場合は、依存先のブランチを土台にするかを、都度判断する。
- コミット時、既存の `pre-commit`（`.husky/pre-commit`）がDocker経由でGitleaksを実行する。Dockerを起動しておく。

## 2. 現状の調査結果（全タスク共通の前提）

### バックエンド（`apps/backend`）
- 実装済みは `src/fetch-qiita.ts`（Qiita取得・保存）のみ。HTTPサーバー、`tsconfig.json` は**存在しない**。
  `src/search.ts` は空、`src/test.ts` はAWS S3のサンプルで、いずれも流用しない。
- `package.json` の依存は `@aws-sdk/client-s3` のみ。`pg`・`dotenv`・`tsx`・`typescript` はリポジトリルートの依存に頼って解決している。
  `scripts.test` は `echo "Error: no test specified" && exit 1` のまま。
- DB接続は `fetch-qiita.ts` の `main()` に、`host: "localhost"` と `port: 5433` が**直書き**されている。
  環境変数 `DB_USER` / `DB_PASSWORD` / `DB_NAME` が未設定のとき、リポジトリルートの `.env` を `dotenv` で読む。
  `.env` にはほかに `QIITA_TOKEN` と `CONNPASS_API_KEY` がある（値は扱わない）。
- テストは `node:test`。`node --import tsx --test <ファイル>` で動き、`apps/backend` 内でも
  `node --import tsx --test "src/**/*.test.js"` で動くことを確認した（Node v26で確認。GitHub ActionsはNode 24）。
  既存のテスト `src/fetch-qiita.test.js` は、`pg` のクライアントを偽物に差し替える方式。
- DBの構造（`apps/backend/README.md`）:
  - `tech_knowledge`：`source`（`qiita` / `connpass`）、`source_id`、`title`、`content`（Markdownの全文）、`url`、`tags text[]`、`published_at`（**NULLを許す**）、`metadata jsonb`、`created_at`
  - 評価数は `metadata->>'qiita_likes_count'` と `metadata->>'qiita_stocks_count'`
  - 既存のインデックス：`(source, published_at DESC)`、`tags` のGIN。タイトル・本文・評価数用のインデックスは**ない**。
- DBは `docker-compose.yml` の `pgvector/pgvector:pg17`（ホストの `5433`）。

### フロントエンド（`apps/frontend`）
- Viteのテンプレートのままである。`src/App.tsx` は雛形の画面で、`src/assets/`（`hero.png`、`react.svg`、`vite.svg`）と
  `public/icons.svg` も雛形用。`index.html` は `lang="en"`、`<title>frontend</title>`。
- 依存は `react` / `react-dom` 19、`vite` 8、`typescript ~6.0`。**ルーターとテスト基盤はない**。
  `lint`（ESLint 10、`typescript-eslint`、`react-hooks`）と `build`（`tsc -b && vite build`）がある。
- `tsconfig.app.json` は `noUnusedLocals` / `noUnusedParameters` / `erasableSyntaxOnly` / `verbatimModuleSyntax` が有効。
  `enum` は使えず、型のみのimportは `import type` と書く必要がある。
- `vite.config.ts` にプロキシ設定はない。

### リポジトリ全体
- CIは `.github/workflows/get_qiita.yml`（日次の収集）のみで、lint・build・testを行うワークフローは**ない**。
- ルートの `package.json` の `test` は未設定。パッケージマネージャーは pnpm 12.18.0、ワークスペースは `apps/*`。
- ルートの `README.md` は2行（見出しの重複）のみで、**UTF-16で保存されている**。編集時に文字化けさせない。

## 3. 共通設計（API契約の確定案）

B1で確定し `apps/backend/README.md` に文書化する。B2〜B4・F1〜F5はこの契約に従う。

### エンドポイント

| メソッド・パス | 追加タスク | 用途 |
|---|---|---|
| `GET /api/articles` | B1 | 記事一覧。タグ（B2）・検索（B3）・ID指定（B4）の条件を段階的に追加 |
| `GET /api/tags` | B2 | タグ件数 |

### `GET /api/articles` のクエリ

| 名前 | 値 | 初期値 | 追加 | 備考 |
|---|---|---|---|---|
| `period` | `24h` / `7d` / `all` | `7d` | B1 | `published_at` が基準。`NULL` は `all` のときだけ含め、末尾に並べる |
| `sort` | `newest` / `likes` / `stocks`。`q` があるとき `relevance` も可 | `newest`（`q` があるときは `relevance`） | B1、B3 | 列挙値は拡張できる形にする |
| `page` | 1以上の整数 | `1` | B1 | 1ページ20件のオフセット方式。`q` 指定時は受け付けない（指定すると400） |
| `tags` | タグ名。**同じキーを繰り返す**（`tags=a&tags=b`） | なし | B2 | AND条件。カンマ区切りにしない |
| `q` | 空白区切りの語 | なし | B3 | 空白のみは指定なしとして扱う |
| `ids` | Qiitaの記事ID。同じキーを繰り返す | なし | B4 | 指定時は `period` / `tags` / `q` / `sort` / `page` を適用しない |

### レスポンス

```jsonc
// 一覧（ids なし）
{
  "items": [
    {
      "id": "Qiitaの記事ID（source_id）",
      "title": "…",
      "excerpt": "本文の先頭50文字程度",
      "url": "https://qiita.com/…",
      "tags": ["…"],
      "publishedAt": "2027-01-01T00:00:00.000Z",
      "likesCount": 0,
      "stocksCount": 0
    }
  ],
  "page": 1,
  "pageSize": 20,
  "totalCount": 123,
  "lastUpdatedAt": "2027-01-01T00:00:00.000Z"
}
// ids 指定時
{ "items": [ /* 同上 */ ], "missingIds": ["…"] }
// エラー
{ "error": { "code": "invalid_parameter", "message": "…" } }
```

- 記事の `id` は DB の uuid ではなく **`source_id`**（Qiitaの記事ID）にする。
  DBを移行しても、端末に保存したお気に入り・既読が壊れない。
- 日時はUTCのISO 8601で返し、日本時間への変換は画面で行う。
- `q` 指定時の `totalCount` は返却件数（最大20）とする。
- エラーのステータスは、不正な値が400、DBなどの内部エラーが500（詳細は返さずサーバーのログにのみ残す）。

### `GET /api/tags` のクエリとレスポンス

- クエリ: `period`、`q`、`tags`（`/api/articles` と同じ意味）、`limit`（初期値50、最大200）、`tagQuery`（タグ名の部分一致で絞り込み。任意）
- レスポンス: `{ "tags": [{ "name": "…", "count": 12 }], "limit": 50 }`。件数の多い順、同数はタグ名順。
- 件数は、`period` と `q` と選択済み `tags` をすべて適用した**全一致記事**に対して数える（検索結果の上位20件ではない）。
  選択済みのタグ自体も結果に含め、その件数は絞り込み後の総数と一致する。

## 4. バックエンドのタスク

### B1: バックエンド基盤と記事一覧API（#24）

**目的**: 読み取り専用のAPIサーバーと、`GET /api/articles`（期間・並び順・ページ）を作る。

**変更・追加するファイル（案）**

| ファイル | 内容 |
|---|---|
| `apps/backend/src/config.ts` | 環境変数の読み込み。`DB_USER` / `DB_PASSWORD` / `DB_NAME` は `fetch-qiita.ts` と同様に未設定ならルートの `.env` を読む。`DB_HOST`（初期値 `localhost`）、`DB_PORT`（初期値 `5433`）、`API_PORT`（初期値 `3001`）を追加 |
| `apps/backend/src/db.ts` | `pg` の `Pool` を作る。接続情報をログに出さない |
| `apps/backend/src/server.ts` | `node:http` のサーバーを `127.0.0.1` で待ち受ける。終了シグナルでサーバーとPoolを閉じる |
| `apps/backend/src/app.ts` | リクエストの振り分け（`GET /api/articles` 以外は404、GET以外は405） |
| `apps/backend/src/lib/params.ts` | クエリの検証・正規化（不正値は例外 → 400） |
| `apps/backend/src/lib/excerpt.ts` | 本文の冒頭の生成 |
| `apps/backend/src/lib/articles-query.ts` | 一覧のSQLと引数を組み立てる関数 |
| `apps/backend/src/lib/http.ts` | JSONの返却、エラー形式の統一 |
| `apps/backend/tsconfig.json` | 型チェック用。`allowImportingTsExtensions`、`noEmit` を有効にする |
| `apps/backend/package.json` | `dev`（`node --import tsx --watch src/server.ts`）、`start`、`test`（`node --import tsx --test "src/**/*.test.*"`）、`typecheck`（`tsc --noEmit`）を追加 |
| `apps/backend/README.md` | 起動方法・環境変数・API契約を追記 |

`fetch-qiita.ts` は変更しない（接続情報の共通化は、この作業の範囲外）。
`pg` / `dotenv` を `apps/backend/package.json` の依存に追加するかは、B1で判断する（追加する場合は `pnpm-lock.yaml` が変わる）。

**実装手順**
1. `config.ts`・`db.ts`・`server.ts`・`app.ts` で、`GET /health`（DBに `SELECT 1`）のみ返すサーバーを作り、起動を確認する。
2. `params.ts` を作る。`period` / `sort` / `page` を検証し、不正値は400にする。`page` は1以上の安全な整数に限る。
3. `articles-query.ts` を作る。条件は常に `source = 'qiita'`。引数は**必ずプレースホルダー**で渡し、`sort` と `period` は許可した値から決めた固定の文字列だけをSQLに組み込む。
   - `period`: `published_at >= now() - interval '24 hours'` / `'7 days'`。`all` は条件なし。
   - 並び順: `newest` は `published_at DESC NULLS LAST, source_id DESC`。
     `likes` / `stocks` は `COALESCE((metadata->>'qiita_likes_count')::int, 0) DESC, published_at DESC NULLS LAST, source_id DESC`（`stocks` も同様）。
   - 本文は `left(content, 300) AS content_head` のように**先頭だけ**取得し、全文をDBから転送しない。
   - 総件数は `COUNT(*) OVER()` か別クエリで取得する。範囲外のページは `items: []` と正しい `totalCount` を返す。
   - 最終更新は `SELECT max(created_at) FROM tech_knowledge WHERE source = 'qiita'`。
4. `excerpt.ts` を作る。Markdownを平文にして先頭50文字にする。
   - 除去する記号: コードブロック（```）、見出しの `#`、画像・リンク（`[text](url)` は `text` を残す）、HTMLタグ、インラインコードのバッククォート、強調・引用・リストの記号。
   - 改行・連続する空白は1つの空白にする。切り詰めは `Array.from` などで**コードポイント単位**に行い、サロゲートペア（絵文字など）を壊さない。切り詰めた場合は末尾に `…` を付ける。
   - 先頭の見出しだけが続くなど、本文が空になる場合は空文字を返す。
5. `GET /api/articles` を `app.ts` に接続し、DBの行をレスポンスの形（3.の契約）に変換する。`publishedAt` が `NULL` の場合の表現（`null`）を決めて文書化する。
6. `package.json` のスクリプトと `tsconfig.json` を整え、`README.md` に契約を書く。

**テスト観点**
- 単体（DB不要）: `params.ts`（既定値、不正値、境界）、`excerpt.ts`（各Markdown記号、絵文字、空、長文）、`articles-query.ts`（`source` 条件が必ず入る、並び順ごとのSQL、引数の位置）。
- 結合（DBあり）: 一時スキーマを作り、`CREATE TABLE <一時スキーマ>.tech_knowledge (LIKE public.tech_knowledge INCLUDING ALL)` で同じ構造の表を作り、
  接続の `search_path` を一時スキーマに向けてテストデータを入れる。終了時に `DROP SCHEMA … CASCADE` する。本番相当の `public` の表は変更しない。
  DBに接続できない場合は、テストを**スキップしたことを明示**する（成功扱いにしない）。
  確認項目: `connpass` の記事が出ない、期間、並び順と同値の安定性、20件ごとのページ、範囲外ページ、評価数がない記事が0、`published_at` が `NULL` の記事の扱い、本文の全文が含まれない。
- サーバー: 404、405、400、500でSQLや接続情報が漏れない。

**完了確認**: `pnpm --filter backend typecheck`、`pnpm --filter backend test`、起動して `curl http://127.0.0.1:3001/api/articles` で確認（外部アドレスからは接続できないこと）。

**注意点**
- 待ち受けは `127.0.0.1` に固定する。`0.0.0.0` にしない。
- 評価数の列を `::int` にするため、数値以外の値が入るとSQLエラーになる。`fetch-qiita.ts` が安全な整数だけを保存しているため通常は起きないが、500になった場合に原因が追えるログを残す。
- 公開先（EKSまたはEC2）の設計は含めない。ただし、設定は環境変数で与え、ホストを固定しない形（`API_HOST` を持たせるかは公開時に判断）にしておく。

### B2: タグのAND絞り込みとタグ件数API（#26）

**目的**: `tags` の複数指定（AND）と `GET /api/tags` を作る。

**変更するファイル（案）**: `lib/params.ts`（`tags` の検証を追加）、`lib/articles-query.ts`（タグ条件の追加）、`lib/tags-query.ts`（新規）、`app.ts`（`/api/tags`）、`apps/backend/README.md`、テスト。

**実装手順**
1. `params.ts` に `tags` を追加する。同じキーの繰り返し（`URLSearchParams.getAll`）で受け、空文字・空白のみ・重複は除く。1個あたり長さ、全体の個数に上限を設ける（例: 各100文字、最大10個）。超過は400。
2. `articles-query.ts` に `tags @> $n::text[]` を追加する（既存のGINインデックスが使える）。タグ名は**配列として1つの引数**で渡す。
3. `tags-query.ts` を作る。条件（`source`、`period`、`tags`、`q`）は記事一覧と**同じ関数**で組み立て、
   `SELECT t.name, count(*) FROM tech_knowledge, unnest(tags) AS t(name) WHERE … GROUP BY t.name ORDER BY count DESC, t.name LIMIT $limit` とする。
   - 条件の組み立てを一覧と共通化し、件数と一覧の `totalCount` が**ずれない**ようにする（`q` はB3で追加するため、共通の関数に差し込める形にしておく）。
   - `tagQuery` は `ILIKE` の特殊文字（`%` `_` `\`）をエスケープして部分一致にする。
4. `/api/tags` を `app.ts` に接続し、契約を文書化する。

**テスト観点**: AND条件（1個・複数個・一致する記事なし）、`period` との併用、`tags` の重複・空文字・上限超過、`%` や `'` を含むタグ名、件数順と同数時のタグ名順、
選択済みタグの件数が一覧の `totalCount` と一致、`limit` の上限、`tags` が `NULL` の記事（`unnest` で落ちるため記事一覧には出ること）。

**注意点**: `q` との併用の確認は、B3の完了後にB3側のPRで行う（B2では `q` を受け付けない）。

### B3: キーワード検索（#27）

**目的**: `q` による検索（複数語AND、関連度順、上位20件、20件内の並べ替え）を作る。

**変更するファイル（案）**: `lib/params.ts`（`q`、`sort=relevance`）、`lib/search-query.ts`（新規）、`lib/articles-query.ts`、`lib/tags-query.ts`、
`apps/backend/sql/pg_trgm.sql`（インデックス用SQL。ディレクトリは新規）、`apps/backend/README.md`、テスト。

**実装手順**
1. `q` を空白（全角空白を含む）で分割して語にする。語の数と長さに上限を設ける（例: 最大5語、各50文字）。語が0個なら検索条件なしとして扱う。
2. 各語を、`%` `_` `\` をエスケープしたうえで `'%' || … || '%'` にして `ILIKE … ESCAPE '\'` で比較する。語は**プレースホルダーで渡し**、SQLに連結しない。
   各語について「タイトル、またはタグ、または本文のいずれかに一致」し、**すべての語がそうである**ことを条件にする。
3. 関連度は、次の順に比較する案とする（具体的な配点は実装時に確定し、文書化する）。
   1. タイトルまたはタグに一致した語の数が多い記事を上位にする。
   2. 本文にも一致した語の数が多い記事を上位にする。
   3. 同点は `published_at DESC NULLS LAST, source_id DESC`。
   タイトルとタグは同等の優先度とする。「タイトル・タグのいずれかに一致すれば、本文のみの一致より必ず上位」となることをテストで固定する。
4. 上位20件は副問い合わせで `ORDER BY 関連度 LIMIT 20` を行い、外側で `sort`（`relevance` / `newest` / `likes` / `stocks`）の並べ替えを適用する。
   20件の外の記事が外側に出ないことを保証する構造にする。
5. `q` 指定時は `page` を400とし、`totalCount` は返却件数にする。`period` と `tags` は内側の条件として適用する。
   `/api/tags` にも `q` を接続し、件数は**上位20件ではなく全一致記事**で数える。
6. `pg_trgm` を導入する。
   - `apps/backend/sql/pg_trgm.sql` に `CREATE EXTENSION IF NOT EXISTS pg_trgm;` と、`title`・`content` の `GIN (… gin_trgm_ops)` を書く。
   - タグは `text[]` のため、そのままでは索引化できない。`array_to_string` は索引に使えない（IMMUTABLEでない）ので、
     IMMUTABLEなラッパー関数を作り、その式の索引にする。同じ式を検索のSQLにも使う。
   - 適用手順（`psql` での実行、権限が必要なこと、既存DBへ適用する前にスキーマを確認すること）を `README.md` に書く。**本タスクで実DBへ適用するかは、利用者に確認する。**
   - `pg_trgm` は3文字未満の語では索引が効かない（日本語は1〜2文字の語が多い）。その場合の性能を`EXPLAIN ANALYZE`で確認し、結果と判断を記録する。
7. 将来のハイブリッド検索を見据え、関連度の算出と候補の取得を `search-query.ts` に閉じ込め、`app.ts` からは「検索条件 → 記事のリスト」の関数として呼ぶ。ベクトルがなくても動くことを維持する。

**テスト観点**
- 複数語のAND（語が別々の列に分かれて一致する場合を含む）、大小文字、全角・半角、日本語、1文字の語。
- `%` `_` `\` `'` を含む検索語が文字として扱われること。
- タイトル・タグ一致が本文のみの一致より上位。同点時の新着順。
- 結果が20件を超えない。`sort` を変えても、20件の集合は変わらない（20件の外が混ざらない）。
- `period` / `tags` との併用、`q` が空白のみの場合は通常の一覧、`page` との併用は400。
- 性能（暫定の目標: 1万件程度で1秒前後）は一時データで確認し、F5で最終確認する。

### B4: お気に入り記事の取得API（#28）

**目的**: `ids` による記事の取得と、存在しないIDの通知を作る。

**変更するファイル（案）**: `lib/params.ts`、`lib/articles-query.ts`（またはID取得用の `lib/articles-by-ids.ts`）、`app.ts`、`apps/backend/README.md`、テスト。

**実装手順**
1. `ids` を同じキーの繰り返しで受け、空文字と重複を除く。1回の上限を **20件**（一覧の1ページと同じ。フロントがお気に入りを20件ずつ取得するため）とし、超過は400にする。ID1件の長さにも上限を設ける。
2. `WHERE source = 'qiita' AND source_id = ANY($1::text[])` で取得する。他の条件（`period` など）は適用しない。`ids` と他のパラメーターが同時に指定された場合は、`ids` を優先して他を無視する（または400にする。どちらかを選んで文書化する）。
3. 要求した順序でなく、**入力の順序**でitemsを返す（お気に入りの保存順を保てる）。DBにないIDは `missingIds` に入れる。
4. 一覧と同じ形式でレスポンスを作る（共通の変換関数を使い、本文の全文は返さない）。

**テスト観点**: 存在するID・存在しないIDの混在、全部存在しない、重複したID、20件ちょうどと21件、期間外の古い記事も取得できる、`connpass` の記事のIDを指定しても返らない、入力順の維持。

## 5. フロントエンドのタスク

### F1: フロントエンド基盤と検索条件のURL同期（#25）

**目的**: 一覧画面の土台、APIクライアント、スマホ向けレイアウト、検索条件とURLの双方向同期を作る。

**変更・追加するファイル（案）**

| ファイル | 内容 |
|---|---|
| `apps/frontend/package.json` | テスト基盤（`vitest`、`@testing-library/react`、`jsdom` など）と `test` スクリプトを追加 |
| `apps/frontend/vite.config.ts` | `server.proxy` で `/api` をバックエンド（`http://127.0.0.1:3001`）へ転送。`test` 設定（`environment: 'jsdom'`） |
| `apps/frontend/index.html` | `lang="ja"`、`<title>` を変更 |
| `apps/frontend/src/App.tsx`、`src/App.css`、`src/index.css` | 雛形の画面とスタイルを、アプリのレイアウトとモバイルファーストの基本スタイルに置き換える。未使用になる `src/assets/*`・`public/icons.svg` は削除する |
| `apps/frontend/src/api/types.ts`、`src/api/client.ts` | 契約（3.）に沿った型と、`fetch` のラッパー（`AbortSignal` 対応、HTTPエラーを例外にする） |
| `apps/frontend/src/search/params.ts` | 検索条件 ⇔ `URLSearchParams` の変換（純粋関数） |
| `apps/frontend/src/search/useSearchState.ts` | URLと同期するフック |
| テスト | `params.test.ts`、`useSearchState.test.tsx`、`client.test.ts` |

**方針の決定（F1で決めて記録する）**
- **推奨**: ルーターのライブラリを追加せず、History API（`pushState` と `popstate`）を使う小さなフックで実装する。画面が1つで、依存を増やさずに済み、テストもしやすい。
  代替はReact Routerで、ルーティングが増えるなら有利だが、非同期のデータ取得後のスクロール復元は自前の調整が必要なため、利点が小さい。
- テストは **Vitest** を推奨する（Viteの設定を共有できる）。`tsconfig.app.json` の `noUnusedLocals` 等と `types: ["vite/client"]` があるため、テストでは `vitest` から**明示的にimport**する（グローバルに頼らない）。
- データ取得はライブラリを追加せず、フックと `AbortController` で行う。

**URLのクエリ**: `q`、`tags`（繰り返し）、`period`、`sort`、`page`、`unread=1`、`favorites=1`。初期値のものはURLに出さず、短く保つ。

**実装手順**
1. Vitestを導入し、既存の `pnpm --filter frontend lint` / `build` が通ることを確認する。
2. `search/params.ts` を作る。`parseSearchParams(URLSearchParams) → SearchState`（不正値は初期値、`tags` は重複・空を除く、`page` は1以上の整数）と、`toSearchParams(SearchState)`。往復で値が変わらないことを保証する。
3. `useSearchState` を作る。状態の更新は2種類にする。
   - **確定**（`commit`）：`history.pushState`。タグの追加・解除、期間・並び順の変更、ページ移動、検索の確定、「未読のみ」「お気に入り」の切り替え。**検索条件の変更時は `page` を1に戻す。**
   - **入力中**：URLを更新しない（キーワードの入力欄のローカル状態にとどめる）。
   - `popstate` で状態を読み直す。
4. APIクライアントを作る。`/api/articles`・`/api/tags` の型を契約と一致させ、ベースのパスは `/api`（開発時はViteのプロキシ、公開時は同一オリジンの想定）にする。
5. レイアウト（ヘッダー、メイン領域、最大幅、余白）とスタイルを作る。幅360px程度のスマートフォンを基準とし、PCでは中央に最大幅を設ける。
6. 雛形の画面・画像を削除する。

**テスト観点**: URLと状態の往復、不正なクエリ値（`page=0`、`period=foo`、`tags` が空など）、`commit` で履歴が1件増える、入力中は履歴が増えない、`popstate` で状態が戻る、条件変更で `page` が1に戻る、APIクライアントのエラー変換。

**完了確認**: `pnpm --filter frontend lint`、`pnpm --filter frontend test`、`pnpm --filter frontend build`、`pnpm --filter frontend dev` での表示。

**注意点**: 状態の型・クエリの名前は後続のF2〜F5がすべて使う。F1のPRで確定させ、後から変えない。

### F2: 記事一覧画面とページ送り（#29）

**目的**: 記事カード、期間・並び順、「前へ」「次へ」、状態表示を作る。

**変更・追加するファイル（案）**: `src/components/ArticleCard.tsx`、`src/components/Pagination.tsx`、`src/components/FilterBar.tsx`（期間・並び順）、
`src/components/StatusView.tsx`（読み込み中・空・エラー）、`src/components/LastUpdated.tsx`、`src/hooks/useArticles.ts`、`src/lib/format.ts`（日時）、`src/App.tsx`、テスト。

**実装手順**
1. `useArticles(state)` を作る。状態は `loading` / `success` / `error`。条件が変わったら前のリクエストを `AbortController` で中断する。
   **成功済みのデータは、再読み込み中・失敗時も保持する**（失敗時は表示中のページを残し、エラー表示と「再試行」ボタンを出す）。
2. `format.ts`：`Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', … })` で日本時間に整形する。`publishedAt` が `null` の場合の表示も決める。
3. `ArticleCard`：タイトルはQiitaへのリンク（`target="_blank"`、`rel="noopener noreferrer"`）。本文の冒頭、タグ、投稿日時、いいね数、ストック数を表示する。詳細画面は作らない。
4. `FilterBar`：期間・並び順の選択。変更は `commit` し、`page` を1に戻す。
5. `Pagination`：総ページ数は `ceil(totalCount / pageSize)`。1ページ目で「前へ」、最終ページで「次へ」を無効にする。ページ番号または「n / 総ページ数」を表示する。
   範囲外のページ（URLを直接変更した場合）は、「該当なし」ではなく**範囲外であることが分かる表示**にして1ページ目への導線を出す。
6. 最終更新と、「評価数は収集時点の値（リアルタイムではない）」の注記を表示する。
7. ページ移動で、表示領域の先頭までスクロールし、フォーカスを見出しなどに移す（F5で詳細を詰める）。

**テスト観点**: カードの表示項目、日本時間の表示、`null` の日時、ページ送りの境界（最初・最後・範囲外）、期間・並び順の変更でURLと表示が更新、読み込み中・空・エラー・再試行（失敗時に直前のデータが残る）、競合する応答（古い応答で新しい表示を上書きしない）。

**注意点**: 検索・タグ・お気に入り・未読は、F3・F4が同じ画面に組み込む。F2では、それらを差し込める構造（`App` が状態を持ち、一覧が状態を受け取る）にしておく。

### F3: タグ絞り込みとキーワード検索のUI（#30）

**目的**: タグの選択（件数付き）、キーワード検索、検索時の表示を作る。

**変更・追加するファイル（案）**: `src/components/TagFilter.tsx`、`src/components/SearchBox.tsx`、`src/hooks/useTags.ts`、`src/components/FilterBar.tsx`（`relevance` の追加）、`src/components/Pagination.tsx`（検索時の非表示）、`src/App.tsx`、テスト。

**実装手順**
1. `useTags(state)`：`/api/tags` を、`period`・`q`・選択済み `tags` で取得する。一覧とは別の状態にし、**タグの取得に失敗しても一覧は表示する**。
2. `TagFilter`：件数付きで件数順に表示する。クリックで追加・解除（`commit`、`page` を1に戻す）。選択済みのタグは強調し、個別に解除できる。「すべて解除」を設ける。
   タグ名での絞り込み入力（`tagQuery`）は、入力を一定時間（例: 300ms）待ってからAPIに送る。**この入力はURLに含めない。**
3. `SearchBox`：入力中の値はローカルの状態。**Enterまたは検索ボタンで `commit`**（履歴1件）。空にして確定すると `q` を外し、通常の一覧に戻る。入力欄は `type="search"` にし、ラベルを付ける。
4. 検索時（`q` あり）：
   - 並び順の既定は `relevance`（関連度）。選択肢は関連度・新着・いいね・ストック。「上位20件の中での並べ替え」であることを表示する。
   - `Pagination` は表示しない。「関連度の上位20件を表示しています」と案内する。
   - `period` と `tags` は併用できる。
5. 0件とエラーを区別して表示する（0件は「条件を変える」案内）。

**テスト観点**: タグの追加・解除・全解除、件数と順序、タグの取得失敗でも一覧は表示される、検索の確定で履歴が1件増える・入力中は増えない、`q` ありで関連度が既定・ページ送りが非表示、`q` を消すとページ送りが戻る、`tagQuery` のデバウンス、戻る操作での復元。

### F4: お気に入り・既読管理と未読のみ表示（#31）

**目的**: お気に入り・既読をlocalStorageに保存し、お気に入り一覧と「未読のみ」を作る。

**変更・追加するファイル（案）**: `src/storage/userState.ts`（保存と読み出し）、`src/hooks/useUserState.ts`、`src/components/FavoriteButton.tsx`、`src/components/ReadToggle.tsx`、`src/components/ArticleCard.tsx`（状態の表示）、
`src/hooks/useFavoriteArticles.ts`、`src/components/FavoritesView.tsx`、`src/App.tsx`、テスト。

**保存形式（案）**
- キー: `tkh:v1:favorites` → `{ "version": 1, "items": [{ "id": "…", "savedAt": "ISO日時" }] }`、`tkh:v1:read` → `{ "version": 1, "ids": ["…"] }`。保存するのは**記事IDのみ**で、記事の内容は保存しない。
- 読み出しで、JSONの破損・想定外の形式・未知のバージョンは、**空の状態として扱い、アプリを落とさない**（破損データを即座に上書きせず、次の保存時に置き換える）。
- 保存に失敗した場合（容量超過、プライベートモードなどで利用不可）は、状態を**更新せず**、`role="alert"` で利用者に通知する。保存できたかのようには表示しない。
- `useSyncExternalStore` と `storage` イベントで、同じブラウザーの別タブの変更も反映する。

**実装手順**
1. `userState.ts`：`getFavorites` / `toggleFavorite` / `getReadIds` / `setRead` を、`{ ok: true } | { ok: false, error }` を返す関数として作る。
2. カードに、お気に入りボタン（`aria-pressed`）と既読・未読の切り替えを付ける。既読の記事は見た目で区別する。
   **記事のリンクを操作したときは、自動で既読にする**（下の「自動既読」を参照）。
3. お気に入り一覧（`favorites=1`）：
   - 保存順（`savedAt` の新しい順）に並べ、**20件ずつ**に区切る（クライアント側のページ送り。`page` をURLに反映）。
   - 現在のページのIDを `GET /api/articles?ids=…`（B4）で取得し、保存順に並べて表示する。`missingIds` は「取得できない記事」として表示し、お気に入りから解除できる。
   - 期間・キーワード・タグの条件は適用しない（条件のUIを隠す）。
4. 「未読のみ」（`unread=1`）：取得済みのページの記事から、既読をブラウザー側で非表示にする。
   **サーバーの件数・タグ件数・検索の上位20件には影響しない**ことを、画面の補足で示す。
   表示中のページがすべて既読で何も表示されない場合は、「このページの記事はすべて既読です」と表示し、次のページへの導線を残す。
5. 端末内のみの保存であることを、画面上の補足で示す（ブラウザーのデータ削除・別端末では引き継がれない）。

**自動既読（決定済み）**: 記事のリンクを開いたとき、自動で既読にし、手動で未読に戻せる。

- **契機**: リンクの `onClick` と `onAuxClick`（中クリック）で、既読にする。Enterなどのキーボード操作は `click` として届くため、同じ処理で扱える。
  右クリックのメニュー（`contextmenu`）や、表示・スクロールでは既読にしない。
  リンクはF2で `target="_blank"` なので、ページ遷移はなく、クリック処理の完了を待たずにリンクを開く。クリックの既定の動作を**キャンセルしない**。
- **冪等**: 既に既読のときは、保存し直さない（保存の失敗通知も出さない）。手動で未読に戻した記事は、次にリンクを開くまで未読のままにする。
- **保存の失敗**: リンクを開く操作は妨げない。失敗は他の保存と同じく `role="alert"` で通知し、状態を更新しない。
- **お気に入り一覧**でも、同じ処理を使う。
- **「未読のみ」**で自動既読にした記事は、その場では一覧から消さない（表示が詰まって、位置がずれるのを避ける）。
  既読の状態は直ちに保存し、見た目（既読の表示）は更新する。非表示にするのは、ページ移動・条件の変更・再読み込みのとき。
  実装は、「未読のみ」の絞り込みに使う既読のID集合を、一覧の取得時（`items` の更新時）に固定して使い、その後の自動既読では更新しない形にする。
- **別タブ**: `storage` イベントで他のタブの既読が届いた場合も、上と同じ扱い（見た目は更新し、非表示にはその場でしない）。

**テスト観点**: 追加・解除・再表示後の保持、保存失敗時の通知と状態不変（`localStorage.setItem` が例外を投げる場合）、壊れた保存データ、別タブの変更の反映、お気に入りの保存順・20件ごとのページ・`missingIds` の表示と解除、「未読のみ」の絞り込みと全件既読のページの表示、`unread` / `favorites` がURLに反映され、お気に入り・既読の中身がURLに含まれないこと。
自動既読: リンクのクリック・中クリック・キーボード操作で既読になる／表示・スクロール・右クリックでは既読にならない／既読の記事は再保存しない／未読に戻した記事が次のクリックまで未読のまま／保存失敗でもリンクの既定の動作がキャンセルされず通知が出る／「未読のみ」で自動既読にした記事がその場で消えず、ページ移動後に非表示になる／お気に入り一覧でも既読になる。

### F5: 初期実装の仕上げ（#32）

**目的**: 戻る操作でのスクロール復元、アクセシビリティ、スマホ確認、性能確認、文書更新を行う。

**変更・追加するファイル（案）**: `src/hooks/useScrollRestoration.ts`、各コンポーネントのアクセシビリティ修正、`README.md`（リポジトリのルート）、`apps/frontend/README.md`、`apps/backend/README.md`、性能確認用のスクリプト（リポジトリには結果の記録のみ残す）。

**実装手順**
1. **スクロール復元**: `history.scrollRestoration = 'manual'` にし、ページ・条件を移動する直前に `window.scrollY` を `history.state`（または `sessionStorage`）に保存する。
   `popstate` で戻ったとき、**データの読み込みが完了してから**保存した位置へスクロールする（読み込み前は高さが足りず復元できないため）。進む操作・新しい条件の確定では先頭にスクロールする。
2. **アクセシビリティ**:
   - ランドマーク（`header` / `main` / `nav`）、見出しの階層、フォームのラベル、`aria-pressed` / `aria-current`。
   - 結果件数や状態の変化は `aria-live="polite"` で通知する。ページ移動後は見出しにフォーカスを移す。
   - ボタン・リンクのタップ領域は44px程度を確保し、キーボードだけで主要な操作ができ、フォーカスが見える。
   - 文字と背景のコントラスト比（本文は4.5:1以上）を確認する。確認はブラウザーの開発者ツール（または拡張機能）で行い、結果を記録する。
3. **スマートフォン確認**: 幅360〜430pxとPC幅で、一覧・検索・タグ・お気に入りを確認し、崩れを修正する。実機または開発者ツールの端末表示を使う。
4. **性能確認**: **本番相当のDBには書き込まない。** `DB_NAME` を別のDB（例: `tech_knowledge_perf`）にして、`generate_series` で1万件程度のダミー記事（日本語を含むタイトル・タグ・本文、評価数）を作成する。
   `EXPLAIN (ANALYZE)` と実際のAPI応答時間で、一覧（各並び順）・検索（1文字・2文字・複数語）・タグ件数を確認する。暫定の目標は1秒前後。結果と、必要な索引の見直しを記録する。確認後、ダミーのDBは削除する。
5. **仕様の確認項目の確認**: `SPEC.md` の「7. 初期実装の確認項目」を一通り確認し、結果を記録する。
6. **文書**: ルートの `README.md`（**UTF-16で保存されている**ため、文字化けしない方法で編集する。必要なら保存形式の変更を利用者に確認する）に、構成、起動手順（DB、バックエンド、フロントエンド）、環境変数、テストコマンド、API概要、お気に入り・既読が端末内のみであること、対象外の項目を書く。
   `apps/frontend/README.md` はViteの雛形のままのため、アプリの説明に置き換える。

**テスト観点**: スクロール復元（保存・復元・先頭へのスクロールの条件）の単体テスト、`jest-axe` などのアクセシビリティの自動検査を導入するかを判断する（導入する場合は依存の追加を利用者に確認する）。

## 6. 全タスク共通のルール

- **各PRに含める検証**:
  - バックエンド: `pnpm --filter backend typecheck`、`pnpm --filter backend test`。
  - フロントエンド: `pnpm --filter frontend lint`、`pnpm --filter frontend test`、`pnpm --filter frontend build`（`test` スクリプトはF1で追加）。
  - 実行しなかった・できなかった検証は、PRに明記する。
- **対象外（初期実装に含めない）**: AWSへの公開、認証の実装、Claudeによる要約、ベクトル検索・埋め込み、PWA化・オフライン閲覧、お気に入り・既読のサーバー保存、CIワークフローの追加。
- **秘密情報**: `.env` の値、トークン、接続情報を、コード・ログ・テスト・PR・Issueに書かない。
- **データの扱い**: 実DB（`public.tech_knowledge`）への書き込み・スキーマ変更・インデックス作成は、利用者の確認なしに行わない。テストは一時スキーマまたは別DBで行う。
- **Git**: コミット・プッシュ・PR作成は、利用者の明示的な指示を受けてから行う。
