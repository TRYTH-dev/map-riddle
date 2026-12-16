-- ============================================================================
-- マイグレーション: Androidアプリ向けログインコード受け渡しテーブル追加
-- 対象テーブル: app_login_codes
-- 作成日: 2026-12-16
--
--
-- AndroidアプリのGoogleログインで、ブラウザ（Chrome Custom Tabs）認証後に
-- アプリへセッションを受け渡すためのワンタイムコードを保持する。
-- - 深いリンク経由: callback.php が発行した code を exchange_token.php で交換
-- - ポーリング経由: login.php で受けた attempt_id / attempt_secret_hash と
-- 紐付けて poll_exchange.php が交換
-- コードは発行から300秒で失効し、交換に成功した時点でその行を削除する
-- （使い捨て）。平文のコードは保存せず SHA-256 ハッシュのみを保持する。
--
--
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
-- --default-character-set=utf8mb4 を明示すること。
-- 4. 実行例:
-- mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261216_add_app_login_codes.sql
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS app_login_codes (
token_hash CHAR(64) NOT NULL PRIMARY KEY,
user_id BIGINT NOT NULL,
email VARCHAR(320) NOT NULL,
display_name VARCHAR(255) NOT NULL,
picture_url TEXT NULL,
language VARCHAR(10) NOT NULL DEFAULT 'ja',
attempt_id VARCHAR(64) NULL,
attempt_secret_hash CHAR(64) NULL,
expires_at DATETIME NOT NULL,
created_at DATETIME NOT NULL,
KEY idx_app_login_codes_expiry (expires_at),
KEY idx_app_login_codes_user (user_id),
KEY idx_app_login_codes_attempt (attempt_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
