# Backend

## Qiita記事の取得と登録

リポジトリルートの `.env` に `DB_USER`、`DB_PASSWORD`、`DB_NAME`、
`QIITA_TOKEN` を設定し、PostgreSQLを `localhost:5433` で起動します。
既存の `tech_knowledge` テーブルと `(source, source_id)` の一意制約が必要です。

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
データを維持したまま、この2項目だけ更新します。既存の `metadata` がJSONオブジェクト
でない場合はエラーになります。表示・並べ替え機能は含みません。
DBへの登録はトランザクションで実行され、途中で失敗した場合はロールバックされます。
コンテナ内から接続できても、ホストからの接続には `.env` の認証情報が必要です。

## GitHub Actionsでの日次実行

`.github/workflows/get_qiita.yml` は、日本時間の毎日0時に実行されます。
GitHub Actionsの画面から手動実行することもできます。実行時刻は遅れる場合があります。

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
