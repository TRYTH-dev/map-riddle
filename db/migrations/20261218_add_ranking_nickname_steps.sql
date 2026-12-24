-- ============================================================================
-- マイグレーション: ランキング用ニックネーム・歩数テーブル追加
-- 対象: users.nickname 追加、user_steps_daily 新規
-- 作成日: 2026-12-18
--
--
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
-- --default-character-set=utf8mb4 を明示すること。
-- ============================================================================

SET NAMES utf8mb4;

-- ランキング表示用ニックネーム（未登録はNULL。初回ランキング画面で登録させる）
ALTER TABLE users
ADD COLUMN IF NOT EXISTS nickname VARCHAR(50) DEFAULT NULL COMMENT 'ランキング表示用ニックネーム';

-- 日別歩数（1ユーザー1日1行。歩数の記録元は別途実装）
CREATE TABLE IF NOT EXISTS user_steps_daily (
user_id BIGINT NOT NULL,
step_date DATE NOT NULL,
steps INT NOT NULL DEFAULT 0,
created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
PRIMARY KEY (user_id, step_date),
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
