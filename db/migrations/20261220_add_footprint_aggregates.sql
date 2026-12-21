-- ============================================================================
-- マイグレーション: 足あと集計テーブル追加
-- 対象: user_daily_distances / user_visited_cells 新規
-- 作成日: 2026-12-20
--
-- アプリから送信された集計値（日別の総移動距離と訪問済み geohash セル）のみを保存する。
-- 生の座標は一切受信・保存しない。
-- ★重要: 適用前に必ず mysqldump 等でバックアップを取得すること。
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS user_daily_distances (
    user_id BIGINT NOT NULL,
    date DATE NOT NULL,
    distance_m DOUBLE NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_visited_cells (
    user_id BIGINT NOT NULL,
    cell VARCHAR(12) NOT NULL,
    first_date DATE NOT NULL,
    last_date DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, cell)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
