-- ============================================================================
-- マイグレーション: quizzes テーブルへの source_url カラム追加（手動スポット登録対応）
-- 対象テーブル: quizzes
-- 作成日: 2026-12-16
--
-- 【適用手順と注意事項】
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
-- 4. 実行例:
--    mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261216_add_quiz_source_url.sql
-- ============================================================================

SET NAMES utf8mb4;

ALTER TABLE quizzes
  ADD COLUMN source_url VARCHAR(500) DEFAULT NULL COMMENT '出典URL' AFTER explanation;
