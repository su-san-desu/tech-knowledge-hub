# Backend

## Qiita記事の取得と登録

リポジトリルートの `.env` に `DB_USER`、`DB_PASSWORD`、`DB_NAME`、
`QIITA_TOKEN` を設定し、PostgreSQLを `localhost:5433` で起動します。
既存の `tech_knowledge` テーブルと `(source, source_id)` の一意制約が必要です。

新規データベースでは、対象DBに `psql` で接続し、次のSQLを実行します。
`vector` 拡張機能の作成には、DBユーザーに必要な権限が必要です。既存のテーブルが
ある場合は実行せず、スキーマと一意制約を確認してください。

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE tech_knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('qiita', 'connpass')),
  source_id text NOT NULL,
  title text NOT NULL,
  content text,
  url text NOT NULL,
  author_name text,
  tags text[],
  published_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  location text,
  title_embedding vector(512),
  content_embedding vector(512),
  embedding_model text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_id)
);

CREATE INDEX idx_tech_knowledge_title_embedding
  ON tech_knowledge USING hnsw (title_embedding vector_cosine_ops);
CREATE INDEX idx_tech_knowledge_content_embedding
  ON tech_knowledge USING hnsw (content_embedding vector_cosine_ops);
CREATE INDEX idx_tech_knowledge_source_published
  ON tech_knowledge (source, published_at DESC);
CREATE INDEX idx_tech_knowledge_tags ON tech_knowledge USING gin (tags);
```

リポジトリルートで次を実行します。

```powershell
node --import tsx apps\backend\src\fetch-qiita.ts
```

バックエンド、AI駆動開発、DBに関するタグと、`AI駆動開発` のタイトルで検索します。
各検索で、UTCの日付を基準に7日前以降の新着記事と、30日前以降でストック数が
5件を超える記事を取得します。検索結果は各ページ最大100件ずつ取得し、Qiita APIの
100ページ上限に達して次のページがある場合はエラーにします。

検索条件間の重複は記事IDで除外します。新規記事の `metadata` には
`qiita_likes_count` と `qiita_stocks_count` を保存し、登録済みの記事は他の
データを維持したまま、この2項目だけ更新します。更新されるのは検索条件に一致して
再取得された記事だけで、検索期間外の記事の評価数は更新されません。
既存の `metadata` がJSONオブジェクト
でない場合はエラーになります。表示・並べ替え機能は含みません。
DBへの登録はトランザクションで実行され、途中で失敗した場合はロールバックされます。
コンテナ内から接続できても、ホストからの接続には `.env` の認証情報が必要です。

本文保存のテストは `node --import tsx --test apps\backend\src\fetch-qiita.test.js`
で実行できます。

## 記事API（読み取り専用）

保存済みのQiita記事を返すAPIサーバーです。Node.js標準の `http` で実装し、
`source = 'qiita'` の記事のみを対象にします。ブラウザーからDBへ直接接続せず、このAPIを経由します。

### 起動とテスト

リポジトリルートで次を実行します。DBの起動と `.env` の `DB_USER`、`DB_PASSWORD`、`DB_NAME` が必要です。

```powershell
pnpm --filter backend dev        # 開発用（ファイル変更で再起動）
pnpm --filter backend start      # 通常起動
pnpm --filter backend typecheck
pnpm --filter backend test
```

- 待ち受けは `127.0.0.1` に固定しています。外部のネットワークからは接続できません。
  公開前の開発用の設定で、認証・HTTPS・公開先の設計は含みません。
- 環境変数（未設定の `DB_USER` / `DB_PASSWORD` / `DB_NAME` はルートの `.env` から読みます）:

| 名前 | 初期値 | 内容 |
|---|---|---|
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | なし（必須） | DBの認証情報。ログやレスポンスには出しません |
| `DB_HOST` | `localhost` | DBのホスト |
| `DB_PORT` | `5433` | DBのポート |
| `API_PORT` | `3001` | APIの待ち受けポート |

- 結合テスト（`src/articles.integration.test.ts`）は、`public.tech_knowledge` と同じ構造の
  一時スキーマを作って検証し、終了時に削除します。`public` の表は変更しません。
  DBに接続できない場合は、成功扱いにせずスキップします。

### `GET /api/articles`

| パラメーター | 値 | 初期値 | 内容 |
|---|---|---|---|
| `period` | `24h` / `7d` / `all` | `7d` | 投稿日時（`published_at`）が基準。`published_at` がない記事は `all` のときだけ含め、末尾に並べる |
| `sort` | `newest` / `likes` / `stocks` | `newest` | `newest` は投稿日時の新しい順。`likes` / `stocks` は評価数の多い順。同じ値は投稿日時の新しい順、記事ID（`source_id`）の降順で安定させる |
| `page` | 1以上の整数 | `1` | 1ページ20件のオフセット方式。範囲外のページは `items: []` を返す |

- 各パラメーターは1回だけ指定できます。値が不正、空、重複している場合と、未対応のパラメーターは400です。
- 後続のタスクで追加するパラメーター名は、ここで予約します。実装されるまでは400になります。

| 名前 | 追加予定 | 内容 |
|---|---|---|
| `tags` | タグ絞り込み | 同じキーを繰り返す（`tags=a&tags=b`）。AND条件 |
| `q` | キーワード検索 | 空白区切りの語。`sort=relevance` を追加。指定時は `page` を受け付けない |
| `ids` | お気に入り取得 | 同じキーを繰り返す。指定時は他の絞り込みを適用しない |

レスポンス（200）:

```jsonc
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
```

- `id` はDBのuuidではなく `source_id` です。DBを移行しても変わらないため、お気に入り・既読の保存キーに使います。
- 日時はUTCのISO 8601です。日本時間への変換は画面で行います。
- `publishedAt` は、DBに値がない場合 `null` です。`tags` が `NULL` の記事は `[]` を返します。
- `likesCount` / `stocksCount` は `metadata` の `qiita_likes_count` / `qiita_stocks_count` です。
  値がない場合は0です。収集済みの値であり、リアルタイムの値ではありません。
- `totalCount` は `period` に一致する記事の総数です。`page` と組み合わせて全ページを辿れます。
- `lastUpdatedAt` は、直近に登録された記事の `created_at` です。記事がない場合は `null` です。
  収集処理の成否は表しません。
- 本文の全文は返しません。DBでは閉じたコードブロックを除いた本文の先頭1000文字だけを取得します。

エラー（共通の形式）:

```json
{ "error": { "code": "invalid_parameter", "message": "period は 24h / 7d / all のいずれかで指定してください" } }
```

| ステータス | `code` | 条件 |
|---|---|---|
| 400 | `invalid_parameter` | パラメーターが不正 |
| 400 | `invalid_request` | リクエストURLが不正 |
| 404 | `not_found` | `/api/articles` 以外のパス |
| 405 | `method_not_allowed` | `GET` 以外のメソッド（`Allow: GET`） |
| 500 | `internal_error` | DBエラーなど。詳細は返さず、サーバーのログにのみ残す |

### `excerpt` の作り方

本文のMarkdownから平文の冒頭を作ります。

1. コードブロック（` ``` ` / `~~~`）は内容ごと除きます。閉じたブロックはDBの取得時に除くため、
   長いコードブロックが先頭にあっても、その後の本文から冒頭を作れます。閉じていない場合は、以降をすべて除きます。
2. 見出し・引用・リストの記号、強調（`*`、`__`、`~~`）、インラインコードのバッククォート、
   表の区切り、水平線、Qiitaの `:::` 記法の行を除きます。
3. 画像は除き、リンク `[text](url)` は `text` を残します。HTMLタグ・コメントを除きます。
4. 改行と連続する空白は、1つの空白にします。
5. 50文字（絵文字などを壊さない書記素単位）を超える場合は、先頭50文字の後ろに `…` を付けます。
   本文が空、またはコードブロックだけの場合は空文字です。

## GitHub Actionsでの日次実行

`.github/workflows/get_qiita.yml` は、日本時間の毎日0時に実行されます。
GitHub Actionsの画面からデフォルトブランチを選択して手動実行することもできます。
それ以外のブランチではジョブはスキップされます。実行時刻は遅れる場合があります。

このPCのDBに接続するため、次の準備が必要です。

1. このPCにWindows x64のself-hosted runnerを登録し、`techknowledge-runner` ラベルを付けます。
2. PC、runner、Docker、DBコンテナを実行時刻に起動した状態にします。
   DBはrunnerから `localhost:5433` でアクセスできる必要があります。
3. GitHubリポジトリのActions secretsに `DB_USER`、`DB_PASSWORD`、`DB_NAME`、
   `QIITA_TOKEN` を登録します。値をワークフローやログに記載しないでください。
4. ワークフローをデフォルトブランチに反映後、Actions画面で手動実行し、結果を確認します。

このリポジトリは公開されているため、self-hosted runnerには信頼できるワークフロー
だけを実行させ、ブランチ保護やアクセス権を適切に設定してください。第三者が変更した
コードをこのrunnerで実行すると、PCやDB、認証情報にアクセスされるおそれがあります。
ジョブのブランチ制限は多層防御の一部であり、ワークフロー自体を変更できる相手への
完全な防御にはなりません。runnerの隔離や最小権限の設定も検討してください。
