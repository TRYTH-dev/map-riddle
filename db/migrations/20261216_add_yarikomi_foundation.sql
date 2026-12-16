-- ============================================================================
-- マイグレーション: やり込み要素基盤（XP・レベル・コイン・アイテム・アバター）テーブル追加
-- 対象テーブル: user_progress, xp_events, avatars, user_avatar,
--              user_unlocked_avatars, items, user_items, user_item_logs,
--              user_item_effects, quiz_hint_uses, coin_logs, gacha_logs
-- 作成日: 2026-12-16
--
-- 【適用手順と注意事項】
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
-- 4. 実行例:
--    mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261216_add_yarikomi_foundation.sql
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS user_progress (
    user_id BIGINT PRIMARY KEY,
    xp_total INT NOT NULL DEFAULT 0,
    level INT NOT NULL DEFAULT 1,
    coin_balance INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS xp_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    event_type VARCHAR(30) NOT NULL,
    ref_spot_id BIGINT NOT NULL DEFAULT 0,
    ref_quiz_id BIGINT NOT NULL DEFAULT 0,
    xp_amount INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_xp_events_user_event_ref (user_id, event_type, ref_spot_id, ref_quiz_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS avatars (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    image_path VARCHAR(255) NOT NULL,
    unlock_type VARCHAR(20) NOT NULL,
    unlock_value INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_avatar (
    user_id BIGINT PRIMARY KEY,
    avatar_id BIGINT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (avatar_id) REFERENCES avatars(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_unlocked_avatars (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    avatar_id BIGINT NOT NULL,
    unlocked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_user_unlocked_avatar (user_id, avatar_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (avatar_id) REFERENCES avatars(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255) NOT NULL DEFAULT '',
    icon_path VARCHAR(255) NULL,
    effect_type VARCHAR(30) NOT NULL,
    effect_params JSON NULL,
    max_hold INT NOT NULL DEFAULT 0,
    stackable TINYINT(1) NOT NULL DEFAULT 1,
    coin_price INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_items (
    user_id BIGINT NOT NULL,
    item_id BIGINT NOT NULL,
    quantity INT NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, item_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_item_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    item_id BIGINT NOT NULL,
    delta INT NOT NULL,
    reason VARCHAR(30) NOT NULL,
    ref_id BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_item_effects (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    item_id BIGINT NOT NULL,
    spot_id BIGINT NULL,
    effect_params JSON NULL,
    started_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    quiz_started_at DATETIME NULL,
    bound_submit_at DATETIME NULL,
    consumed_submit_at DATETIME NULL,
    KEY idx_user_item_effects_active (user_id, expires_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS quiz_hint_uses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    quiz_id BIGINT NOT NULL,
    eliminated_choice VARCHAR(10) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_quiz_hint_user_quiz (user_id, quiz_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS coin_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    delta INT NOT NULL,
    reason VARCHAR(30) NOT NULL,
    ref_id BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS gacha_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    cost_coin INT NOT NULL,
    result_type VARCHAR(20) NOT NULL,
    result_avatar_id BIGINT NULL,
    result_item_id BIGINT NULL,
    result_quantity INT NOT NULL DEFAULT 0,
    converted_coin INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO avatars (code, name, image_path, unlock_type, unlock_value)
VALUES
    ('base_default',   'たびびとの服',     'assets/avatars/base_default.png',   'initial',     0),
    ('lv3_explorer',   '探検家の服',       'assets/avatars/lv3_explorer.png',   'level',       3),
    ('lv5_sailor',     '港町の服',         'assets/avatars/lv5_sailor.png',     'level',       5),
    ('lv8_shrine',     '神社の装い',       'assets/avatars/lv8_shrine.png',     'level',       8),
    ('lv12_castle',    '城下町の装い',     'assets/avatars/lv12_castle.png',    'level',       12),
    ('lv16_master',    '旅の達人の装い',   'assets/avatars/lv16_master.png',    'level',       16),
    ('badge10',        'バッジコレクター', 'assets/avatars/badge10.png',        'badge_count', 10),
    ('badge30',        'バッジ30の証',     'assets/avatars/badge30.png',        'badge_count', 30),
    ('badge80',        'バッジ80の証',     'assets/avatars/badge80.png',        'badge_count', 80),
    ('gacha_festival', '祭りの装い',       'assets/avatars/gacha_festival.png', 'gacha',       0),
    ('gacha_snow',     '雪国の装い',       'assets/avatars/gacha_snow.png',     'gacha',       0),
    ('gacha_star',     '星空の装い',       'assets/avatars/gacha_star.png',     'gacha',       0)
ON DUPLICATE KEY UPDATE
    name         = VALUES(name),
    image_path   = VALUES(image_path),
    unlock_type  = VALUES(unlock_type),
    unlock_value = VALUES(unlock_value);

INSERT INTO items (code, name, description, effect_type, effect_params, max_hold, stackable, coin_price)
VALUES
    ('range_ticket', '範囲拡大チケット', '30分間、クイズに挑戦できる範囲が200mに広がります', 'radius_expand', '{"radius_m":200,"duration_sec":1800}', 10, 1, 100),
    ('hint_ticket',  'ヒントチケット',   'クイズの不正解の選択肢を1つ消すことができます',     'hint',          '{}',                                  20, 1, 50),
    ('xp_boost',     'XPブースト',       '30分間、クイズ正解やスポットクリアで獲得するXPが1.5倍になります', 'xp_boost', '{"multiplier":1.5,"duration_sec":1800}', 5, 1, NULL),
    ('peek_ticket',  'おためしチケット', '30分間、現地に行かなくてもクイズをおためし閲覧できます', 'peek',      '{"duration_sec":1800}',               20, 1, 30)
ON DUPLICATE KEY UPDATE
    name          = VALUES(name),
    description   = VALUES(description),
    effect_type   = VALUES(effect_type),
    effect_params = VALUES(effect_params),
    max_hold      = VALUES(max_hold),
    stackable     = VALUES(stackable),
    coin_price    = VALUES(coin_price);
