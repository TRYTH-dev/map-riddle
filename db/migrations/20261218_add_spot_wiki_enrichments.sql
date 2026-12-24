-- ============================================================================
-- マイグレーション: 施設 Wikipedia 補完データ格納テーブルの追加
-- 対象テーブル: spot_wiki_enrichments（新規）
-- 作成日: 2026-12-18
--
-- Web / RN クライアントからの Wikipedia Action API 直接呼び出しを廃止し、
-- サーバー側 CLI バッチ（tools/wiki/fetch_spot_wiki_enrichments.php）が
-- 検証済み Wikipedia 記事情報を 1 スポット 1 回取得して永続化するためのテーブル。
--
-- - spot_id: spots.id（BIGINT）と 1:1 対応。spots 削除時は CASCADE で連動削除する。
-- - status: バッチの実行状態（'fetched' / 'no_match' / 'failed'）。
--   クライアント向け API に露出するのは status = 'fetched' の検証済みデータのみ。
--   'no_match' を未試行と区別することで、週次バッチが毎回同じ未ヒット施設を再照会するのを防ぐ。
-- - wiki_title / wiki_extract / wiki_url / wiki_thumbnail_url / fetched_at:
--   検証を通過した Wikipedia 記事情報。再取得時の失敗・未ヒットでは既存値を消去しない。
-- - last_attempt_at / last_http_status / last_error:
--   再実行制御（クールダウン・リトライ閾値）と運用診断用のメタデータ。
--
-- 適用上の注意:
-- 1. 適用順序: 必ず ステージング環境 -> 本番環境 の順で適用すること。
--    バッチ実行前にこのマイグレーションを適用すること。
--    （API 側は本テーブル未作成でも 500 にせず wiki_* を null で返す防御設計）
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
-- 4. 実行例:
--    mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261218_add_spot_wiki_enrichments.sql
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS spot_wiki_enrichments (
    spot_id BIGINT NOT NULL PRIMARY KEY,
    status VARCHAR(20) NOT NULL COMMENT 'fetched / no_match / failed',
    wiki_title VARCHAR(255) DEFAULT NULL COMMENT '検証済み Wikipedia 記事タイトル',
    wiki_extract TEXT DEFAULT NULL COMMENT '検証済み Wikipedia 概要テキスト',
    wiki_url VARCHAR(512) DEFAULT NULL COMMENT '検証済み ja.wikipedia.org 記事URL',
    wiki_thumbnail_url VARCHAR(1000) DEFAULT NULL COMMENT '検証済みサムネイルURL (HTTPS)',
    fetched_at DATETIME DEFAULT NULL COMMENT '検証済みデータの最終取得日時',
    last_attempt_at DATETIME NOT NULL COMMENT '最終試行日時（リトライ制御用）',
    last_http_status SMALLINT UNSIGNED DEFAULT NULL COMMENT '最終試行のHTTPステータス',
    last_error VARCHAR(255) DEFAULT NULL COMMENT 'failed時のエラー要約（機密情報なし）',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_spot_wiki_status_attempt (status, last_attempt_at),
    KEY idx_spot_wiki_fetched_at (fetched_at),
    CONSTRAINT fk_spot_wiki_enrichments_spot
        FOREIGN KEY (spot_id) REFERENCES spots(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
