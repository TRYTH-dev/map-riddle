-- ★【追加】INSERT IGNORE で重複登録を防ぐためのユニーク制約（user_id と badge_id の組み合わせ）
ALTER TABLE user_badges
  ADD UNIQUE KEY unique_user_badge (user_id, badge_id);

-- ★【追加】39個分のバッジマスタを重複なしで登録するSQL（badge.sql用）
-- 39個分のバッジマスタを重複なしで登録するSQL（badge.sql用）
INSERT IGNORE INTO badges (id, spot_id, name, image_path) VALUES
  (1, 1, 'スポット01', 'badgepng/01_spot.png'),
  (2, 2, 'スポット02', 'badgepng/02_spot.png'),
  (3, 3, 'スポット03', 'badgepng/03_spot.png'),
  (4, 4, 'スポット04', 'badgepng/04_spot.png'),
  (5, 5, 'スポット05', 'badgepng/05_spot.png'),
  (6, 6, 'スポット06', 'badgepng/06_spot.png'),
  (7, 7, 'スポット07', 'badgepng/07_spot.png'),
  (8, 8, 'スポット08', 'badgepng/08_spot.png'),
  (9, 9, 'スポット09', 'badgepng/09_spot.png'),
  (10, 10, 'スポット10', 'badgepng/10_spot.png'),
  (11, 11, 'スポット11', 'badgepng/11_spot.png'),
  (12, 12, 'スポット12', 'badgepng/12_spot.png'),
  (13, 13, 'スポット13', 'badgepng/13_spot.png'),
  (14, 14, 'スポット14', 'badgepng/14_spot.png'),
  (15, 15, 'スポット15', 'badgepng/15_spot.png'),
  (16, 16, 'スポット16', 'badgepng/16_spot.png'),
  (17, 17, 'スポット17', 'badgepng/17_spot.png'),
  (18, 18, 'スポット18', 'badgepng/18_spot.png'),
  (19, 19, 'スポット19', 'badgepng/19_spot.png'),
  (20, 20, 'スポット20', 'badgepng/20_spot.png'),
  (21, 21, 'スポット21', 'badgepng/21_spot.png'),
  (22, 22, 'スポット22', 'badgepng/22_spot.png'),
  (23, 23, 'スポット23', 'badgepng/23_spot.png'),
  (24, 24, 'スポット24', 'badgepng/24_spot.png'),
  (25, 25, 'スポット25', 'badgepng/25_spot.png'),
  (26, 26, 'スポット26', 'badgepng/26_spot.png'),
  (27, 27, 'スポット27', 'badgepng/27_spot.png'),
  (28, 28, 'スポット28', 'badgepng/28_spot.png'),
  (29, 29, 'スポット29', 'badgepng/29_spot.png'),
  (30, 30, 'スポット30', 'badgepng/30_spot.png'),
  (31, 31, 'スポット31', 'badgepng/31_spot.png'),
  (32, 32, 'スポット32', 'badgepng/32_spot.png'),
  (33, 33, 'スポット33', 'badgepng/33_spot.png'),
  (34, 34, 'スポット34', 'badgepng/34_spot.png'),
  (35, 35, 'スポット35', 'badgepng/35_spot.png'),
  (36, 36, 'スポット36', 'badgepng/36_spot.png'),
  (37, 37, 'スポット37', 'badgepng/37_spot.png'),
  (38, 38, 'スポット38', 'badgepng/38_spot.png'),
  (39, 39, 'スポット39', 'badgepng/39_spot.png');

CREATE TABLE IF NOT EXISTS user_badges (
    id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,                          -- ログインユーザーのID
  spot_id INT NOT NULL,                          -- スポットID（1〜39）
  badge_name VARCHAR(255) DEFAULT '',            -- バッジ名
  image_path VARCHAR(255) DEFAULT '',            -- バッジ画像パス
  earned_at DATETIME DEFAULT CURRENT_TIMESTAMP,  -- 獲得日時
  UNIQUE KEY unique_user_spot_badge (user_id, spot_id), -- 同じスポットの重複保存を防止
  CONSTRAINT chk_spot_id_range CHECK (spot_id BETWEEN 1 AND 39) -- 1〜39番のみ許可
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE OR REPLACE VIEW user_badge_progress AS
SELECT
  user_id,
  COUNT(DISTINCT spot_id) AS earned_count,
  39 AS total_badges,
  ROUND(COUNT(DISTINCT spot_id) / 39 * 100, 1) AS completion_rate,
  CASE WHEN COUNT(DISTINCT spot_id) >= 39 THEN 1 ELSE 0 END AS is_all_completed
FROM user_badges
WHERE spot_id BETWEEN 1 AND 39
GROUP BY user_id;