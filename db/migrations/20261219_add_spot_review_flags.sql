-- ============================================================================
-- マイグレーション: スポット要検討フラグ（デバッグモード スポット管理）用テーブル追加
-- 対象: spot_review_flags 新規
-- 作成日: 2026-12-19
--
-- ★重要: このマイグレーションはステージング DB にのみ適用すること。
--   本番 DB には絶対に適用しないこと（デバッグモードはステージング専用機能で、
--   本番では API ファイル自体が compose.prod.yaml の 404 スタブで無効化される）。
-- 1. 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 2. 文字コード指定 mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
--
-- 補足:
--   - ステージング専用テーブル。2026-12-19 の全件回帰で PASS 以外と判定された
--     137 スポット（FAIL 87 / WARN 50）の判定結果と、レビュー状況を保持する。
--   - 初期データは続けて 20261219_seed_spot_review_flags.sql を適用して投入する
--     （本マイグレーションの直後に、空のテーブルへ1回だけ実行する）。
--   - 外部キーは設けない（仕様どおり）。スポット削除時の掃除はデバッグ API 側で行う。
-- ============================================================================

SET NAMES utf8mb4;

-- verdict: FAIL / WARN
-- reasons: [{"flag": "<FLAG_NAME>", "reason": "<日本語の理由>"}, ...]
-- status : unreviewed / adjusted / accepted / recheck
CREATE TABLE IF NOT EXISTS spot_review_flags (
    spot_id BIGINT PRIMARY KEY,
    verdict VARCHAR(8) NOT NULL,
    reasons JSON NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'unreviewed',
    original_latitude DECIMAL(10, 7) NOT NULL,
    original_longitude DECIMAL(10, 7) NOT NULL,
    note VARCHAR(1000) NULL,
    reviewed_by BIGINT NULL,
    reviewed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
