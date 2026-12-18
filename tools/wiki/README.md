# 施設 Wikipedia 補完バッチ運用ガイド（Server-Side Batch）

## 1. 目的とアーキテクチャ

従来は Web（`html/kankoupage.html`）および React Native アプリ（`app/`）の各クライアントが直接日本語版 Wikipedia Action API（`https://ja.wikipedia.org/w/api.php`）へアクセスしていたため、実機での一斉アクセスにより HTTP 429（レート制限）が発生していました。

本バッチ（`tools/wiki/fetch_spot_wiki_enrichments.php`）は、Wikipedia からの記事取得・検証をサーバー側の単一逐次プロセスへ集約します。

- **バッチ（PHP CLI 専用）**: 公開 Web ルート（`html/`）外に配置。`spots` テーブルと `html/api/lib/spot_master.php` の共通マスタロジックを読み込み、対象スポット（DB 紹介文が未設定または定型文の施設）に対して検証済み Wikipedia 情報を 1 スポットずつ取得し、`spot_wiki_enrichments` テーブルに永続化します。
- **API（`html/api/spots.php`）**: `spot_wiki_enrichments` を `LEFT JOIN` し、`status = 'fetched'` の検証済みレコードのみ `wiki_title` / `wiki_extract` / `wiki_url` / `wiki_thumbnail_url` / `wiki_fetched_at` として返却します。既存の `description` 等の項目は変更しません。
- **Web / RN クライアント**: `GET /api/spots.php` のレスポンスのみを参照し、Wikipedia Action API へ直接アクセスしません。

---

## 2. マイグレーション適用順序

1. **先に DB マイグレーションを適用する**（ステージング → 本番の順）:
   - 対象ファイル: `db/migrations/20261218_add_spot_wiki_enrichments.sql`
   - 事前に `mysqldump` 等でバックアップを取得し、`--default-character-set=utf8mb4` を指定して適用してください。
   - 本バッチは `spot_wiki_enrichments` テーブルが存在しない場合、終了コード `1` で安全に停止します。
2. **API 側の防御設計**:
   - `html/api/spots.php` は `spotMasterHasWikiEnrichmentsTable()` でテーブル有無を判定するため、マイグレーション未適用状態で API コードが先に配置されても HTTP 500 にならず、5 つの `wiki_*` 項目を `null` として正常応答します。
3. **バッチの初回実行**:
   - マイグレーション適用後、まず `--dry-run` と `--spot-id=<ID>` で動作を確認してから、通常の補完実行を行ってください。

---

## 3. 前提条件と設定（環境変数）

- **PHP CLI**: PHP 8.2 以上（`pdo_mysql`, `curl`, `mbstring` 拡張を推奨。`curl` 非搭載環境では stream フォールバックあり）。Web SAPI からの実行は拒否されます。
- **DB 接続設定**: `html/api/config/db.php` は HTTP ヘッダ出力と終了処理を含むため CLI では読み込まず、以下の環境変数（または `--env-file=<PATH>`）から読み取ります。認証情報をコードやログへハードコードしません。
  - `DB_HOST`（必須）
  - `DB_PORT`（任意、未指定時は `3306`）
  - `DB_NAME`（必須、未設定時は `MYSQL_DATABASE` を参照）
  - `DB_USER`（必須、未設定時は `MYSQL_USER` を参照）
  - `DB_PASS`（必須、未設定時は `MYSQL_PASSWORD` を参照）

Docker コンテナ（例: `map-riddle-prod`）上で実行する場合、コンテナ環境変数 `DB_HOST` / `DB_NAME` / `DB_USER` / `DB_PASS` をそのまま利用できます（リポジトリの `tools/` をコンテナ内へマウントまたは配置する前提）。ホスト側 PHP CLI から接続する場合は、`DB_HOST`・`DB_PORT`・認証情報を環境変数または権限保護された `.env` ファイル（`--env-file`）で渡してください。

---

## 4. CLI オプションと実行例

| オプション | 説明 |
| --- | --- |
| `--dry-run` | Wikipedia API 呼び出し・DB 書き込みを一切行わず、対象候補件数と検索クエリ（Query 1 / Query 2）一覧を表示 |
| `--limit=<N>` | 1 回の実行で処理する最大スポット件数（正の整数） |
| `--spot-id=<ID>` | 指定した 1 スポットのみを対象とする（検証・保存ルールは通常実行と同一） |
| `--sleep-ms=<MS>` | 全 Wikipedia HTTP リクエスト間の最小待機時間（デフォルト `1200` ms、下限 `1000` ms。`1000` 未満はエラー終了） |
| `--refresh-stale-days=<DAYS>` | `fetched_at` が指定日数以上経過した `fetched` 行を再取得対象に含める（`0` で即時再取得） |
| `--retry-no-match-days=<DAYS>` | `no_match` 行の最終試行から指定日数以上経過したものを再試行（デフォルト `90` 日、`never` で無効化） |
| `--retry-failed-days=<DAYS>` | `failed` 行の最終試行から指定日数以上経過したものを再試行（デフォルト `7` 日、`never` で無効化） |
| `--env-file=<PATH>` | 環境変数が未設定の場合に参照する `.env` ファイルパス |
| `--self-test` | DB・外部通信を一切使わずに組み込みフィクスチャ検証を実行 |
| `--help` | ヘルプ表示 |

### 実行例

```bash
# 0. オフライン自己診断（DB・外部通信なし）
php tools/wiki/fetch_spot_wiki_enrichments.php --self-test

# 1. Dry-run（候補確認のみ、外部通信・DB 書き込みなし）
php tools/wiki/fetch_spot_wiki_enrichments.php --dry-run

# 2. 単一スポット検証実行（例: spot_id=1）
php tools/wiki/fetch_spot_wiki_enrichments.php --spot-id=1

# 3. 件数上限付き補完実行（初回投入や段階的補完向け）
php tools/wiki/fetch_spot_wiki_enrichments.php --limit=30 --sleep-ms=1200

# 4. 古い検証済みデータの定期リフレッシュ（90日以上経過分を対象、上限50件）
php tools/wiki/fetch_spot_wiki_enrichments.php --refresh-stale-days=90 --limit=50 --sleep-ms=1500
```

---

## 5. レート制限対策・再開・排他制御・終了コード

- **User-Agent**:
  `KankoreWikiBatch/1.0 (https://map-riddle.zyuuuukak1n.dev; server-side spot enrichment)`
- **逐次実行・ペーシング**:
  並列ワーカーは使用せず、`spot_id ASC` の決定論的順序で 1 件ずつ処理します。Query 1 と Query 2 の間を含め、**すべての Wikipedia HTTP リクエスト間に最低 1,000 ms**（デフォルト 1,200 ms）の待機を強制します。HTTP タイムアウトは 15 秒です。
- **HTTP 429 / 403 時の即時停止と安全な再開**:
  - Wikipedia から HTTP `429`（レート制限）または HTTP `403`（UA/IP ブロック疑い）を受信した場合、**同一実行内で待機リトライせず即座に実行全体を停止**します。
  - `Retry-After` ヘッダが存在する場合は標準エラー出力およびサマリーへ出力します。
  - 当該スポットのレコードは `failed` や `no_match` として記録せず未変更のまま残し、それ以前に完了したスポットのトランザクションコミットは維持します。
  - 次回実行時は未処理の先頭 `spot_id` から自動的に再開されます。
- **一過性エラー（HTTP 5xx / ネットワーク障害）**:
  - 1 スポットごとの一過性エラーは `status = 'failed'` と `last_attempt_at` / `last_http_status` / `last_error` を記録して次スポットへ進みます（`no_match` にはしません）。
  - 既存の検証済みレコード（`fetched`）に対するリフレッシュが `failed` または `no_match` になった場合でも、**既存の `wiki_title` / `wiki_extract` / `wiki_url` / `wiki_thumbnail_url` / `fetched_at` は消去せず保持**し、試行メタデータのみ更新します。
- **多重起動防止（ロック機構）**:
  - 本実行時（`--dry-run` を除く）は MySQL アドバイザリロック `GET_LOCK('kankore_spot_wiki_enrichments_batch', 0)` を取得し、終了時の `finally` ブロックで `RELEASE_LOCK(...)` を実行します。既に別プロセスが稼働中の場合は終了コード `3` で終了します。
- **サマリー出力**:
  実行終了時に以下の形式で 1 行サマリーを出力します（認証情報・Cookie 等は出力しません）。
  ```text
  [SUMMARY] examined=181 skipped=151 processed=30 fetched=22 no_match=8 failed=0 http_requests=38 stopped=none elapsed_sec=49.82 exit_code=0
  ```

### 終了コード一覧

| 終了コード | 意味 |
| --- | --- |
| `0` | 正常終了（個別スポットの `no_match` / 一過性 `failed` を含む） |
| `1` | 致命的エラー（CLI 引数不正、環境変数不足、DB 接続/書き込み失敗、`spot_wiki_enrichments` 未作成） |
| `2` | レート制限・ブロックによる即時停止（HTTP `429` または HTTP `403`） |
| `3` | ロック競合（別インスタンスが実行中） |

---

## 6. 推奨 cron 設定例（ubuntu-ls・ドキュメント用サンプル）

> **注意**: 以下はマージ後に運用担当者（Kuro 等）が登録するための**設定例（ドキュメントのみ）**です。このリポジトリ変更単体では cron 登録を行っていません。パスおよびコンテナ名・ログ保存先は実環境に合わせて調整してください。

- **週次補完ジョブ**: 新規追加スポットの未取得分（および 7 日以上経過した `failed`・90 日以上経過した `no_match`）を毎週日曜 04:15 JST に補完。既存の `fetched` 行はスキップされます。
- **月次リフレッシュジョブ（任意・分離運用）**: 取得から 90 日以上経過した `fetched` 行を毎月 1 日 05:00 JST に最大 50 件ずつ緩やかに再検証（失敗時も既存データを保持）。

```cron
# Example only — do NOT apply blindly; verify paths, container name, and TZ on ubuntu-ls.
# Weekly fill for missing enrichments (Sundays 04:15 JST)
15 4 * * 0 cd /path/to/map-riddle && /usr/bin/php tools/wiki/fetch_spot_wiki_enrichments.php --env-file=.env --sleep-ms=1200 >> /var/log/kankore/wiki_enrich_fill.log 2>&1

# Monthly stale refresh for enrichments older than 90 days (1st of month 05:00 JST, capped at 50 spots)
0 5 1 * * cd /path/to/map-riddle && /usr/bin/php tools/wiki/fetch_spot_wiki_enrichments.php --env-file=.env --refresh-stale-days=90 --limit=50 --sleep-ms=1500 >> /var/log/kankore/wiki_enrich_refresh.log 2>&1
```
