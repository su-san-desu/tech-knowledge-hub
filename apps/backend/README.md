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
