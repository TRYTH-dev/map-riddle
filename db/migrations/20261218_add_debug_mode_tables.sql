-- ============================================================================
-- マイグレーション: ステージング専用デバッグモード用テーブル追加
-- 対象: debug_users / debug_audit_log 新規
-- 作成日: 2026-12-18
--
-- ★重要: このマイグレーションはステージング DB にのみ適用すること。
--   本番 DB には絶対に適用しないこと（デバッグモードはステージング専用機能で、
--   本番では API ファイル自体が compose.prod.yaml の 404 スタブで無効化される）。
-- 1. 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 2. 文字コード指定: mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
-- ============================================================================

SET NAMES utf8mb4;

-- デバッグモード入室済みアカウント（パスワード認証を通過した記録）
CREATE TABLE IF NOT EXISTS debug_users (
    user_id BIGINT PRIMARY KEY,
    granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    granted_by_note VARCHAR(255) NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- デバッグ操作の監査ログ（誰が・いつ・何を・対象・変更内容）
CREATE TABLE IF NOT EXISTS debug_audit_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    action VARCHAR(64) NOT NULL,
    target VARCHAR(191) NULL,
    detail JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_debug_audit_user_created (user_id, created_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
