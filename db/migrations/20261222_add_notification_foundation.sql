-- ============================================================================
-- マイグレーション: プッシュ通知・お知らせ基盤の追加
-- 対象: push_tokens / announcements / announcement_reads 新規
-- 作成日: 2026-12-22
--
-- 端末ごとの通知トークン、お知らせの公開期間、ユーザーごとの既読状態を管理する。
-- ★重要: 適用前に必ず mysqldump 等でバックアップを取得すること。
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS push_tokens (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    token VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    platform VARCHAR(16) NOT NULL COMMENT 'ios|android|web',
    device_name VARCHAR(128) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_seen_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_push_tokens_token (token),
    KEY idx_push_tokens_user_active (user_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS announcements (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    partner_id BIGINT NULL,
    type VARCHAR(16) NOT NULL DEFAULT 'info' COMMENT 'info|tieup|survey',
    title VARCHAR(191) NOT NULL,
    body TEXT NOT NULL,
    link_type VARCHAR(16) NOT NULL DEFAULT 'none' COMMENT 'none|url|screen|survey',
    link_value VARCHAR(255) NULL,
    is_popup TINYINT(1) NOT NULL DEFAULT 0,
    priority INT NOT NULL DEFAULT 0,
    status VARCHAR(16) NOT NULL DEFAULT 'draft' COMMENT 'draft|published|archived',
    starts_at DATETIME NULL,
    ends_at DATETIME NULL,
    created_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_announcements_visibility (status, starts_at, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS announcement_reads (
    announcement_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (announcement_id, user_id),
    KEY idx_announcement_reads_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
