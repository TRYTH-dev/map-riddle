-- ============================================================================
-- マイグレーション: Sign in with Apple 用の認証プロバイダ分離
-- 対象テーブル: auth_identities（新規）, users（google_sub の NULL 許可・email の一意制約緩和）
-- 作成日: 2026-12-17
--
-- Google と Apple のログインを併設するため、外部IDを users 本体から分離する。
-- - auth_identities: (provider, provider_sub) → user_id の対応表。
--   既存の Google ユーザーは users.google_sub から補完する。
-- - users.google_sub: Apple 専用ユーザーは値を持たないため NULL を許可する
--   （UNIQUE は維持。MySQL の UNIQUE 索引は NULL を複数許容する）。
-- - users.email: 同じメールアドレスでも Google と Apple は別アカウントとして
--   扱う仕様（アカウント連携はしない）のため、UNIQUE を外して通常の索引にする。
--   メールアドレスは識別子として使わない（識別は provider + provider_sub）。
--
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
--    コード側もこのマイグレーション適用後にデプロイすること
--    （Apple ログインは auth_identities 前提。Google ログインはテーブルが
--    無くても動作するよう防御的に実装してある）。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
-- --default-character-set=utf8mb4 を明示すること。
-- 4. 実行例:
-- mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261217_add_apple_signin.sql
-- 5. DROP INDEX email が失敗する場合は、SHOW INDEX FROM users; で email 列の
--    索引名を確認してから実行すること（init.sql 由来の場合は email）。
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS auth_identities (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    provider VARCHAR(20) NOT NULL,
    provider_sub VARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_auth_provider_sub (provider, provider_sub),
    KEY idx_auth_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 既存の Google ユーザーの identity を補完する
INSERT IGNORE INTO auth_identities (user_id, provider, provider_sub)
SELECT id, 'google', google_sub
FROM users
WHERE google_sub IS NOT NULL AND google_sub <> '';

-- Apple 専用ユーザーは google_sub を持たないため NULL を許可する
ALTER TABLE users MODIFY COLUMN google_sub VARCHAR(255) NULL DEFAULT NULL;

-- 同一メールアドレスでもプロバイダごとに別アカウントを許すため一意制約を外す
ALTER TABLE users DROP INDEX email, ADD KEY idx_users_email (email);
