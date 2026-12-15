-- ★【追加】INSERT IGNORE で重複登録を防ぐためのユニーク制約（user_id と badge_id の組み合わせ）
ALTER TABLE user_badges
  ADD UNIQUE KEY unique_user_badge (user_id, badge_id);

-- ★【追加】39個分のバッジマスタを重複なしで登録するSQL（badge.sql用）
-- 39個分のバッジマスタを重複なしで登録するSQL（badge.sql用）
INSERT IGNORE INTO badges (id, spot_id, name, image_path) VALUES
  (1, 1, 'スポット01', 'assets/badges/spot_01.png'),
  (2, 2, 'スポット02', 'assets/badges/spot_02.png'),
  (3, 3, 'スポット03', 'assets/badges/spot_03.png'),
  (4, 4, 'スポット04', 'assets/badges/spot_04.png'),
  (5, 5, 'スポット05', 'assets/badges/spot_05.png'),
  (6, 6, 'スポット06', 'assets/badges/spot_06.png'),
  (7, 7, 'スポット07', 'assets/badges/spot_07.png'),
  (8, 8, 'スポット08', 'assets/badges/spot_08.png'),
  (9, 9, 'スポット09', 'assets/badges/spot_09.png'),
  (10, 10, 'スポット10', 'assets/badges/spot_10.png'),
  (11, 11, 'スポット11', 'assets/badges/spot_11.png'),
  (12, 12, 'スポット12', 'assets/badges/spot_12.png'),
  (13, 13, 'スポット13', 'assets/badges/spot_13.png'),
  (14, 14, 'スポット14', 'assets/badges/spot_14.png'),
  (15, 15, 'スポット15', 'assets/badges/spot_15.png'),
  (16, 16, 'スポット16', 'assets/badges/spot_16.png'),
  (17, 17, 'スポット17', 'assets/badges/spot_17.png'),
  (18, 18, 'スポット18', 'assets/badges/spot_18.png'),
  (19, 19, 'スポット19', 'assets/badges/spot_19.png'),
  (20, 20, 'スポット20', 'assets/badges/spot_20.png'),
  (21, 21, 'スポット21', 'assets/badges/spot_21.png'),
  (22, 22, 'スポット22', 'assets/badges/spot_22.png'),
  (23, 23, 'スポット23', 'assets/badges/spot_23.png'),
  (24, 24, 'スポット24', 'assets/badges/spot_24.png'),
  (25, 25, 'スポット25', 'assets/badges/spot_25.png'),
  (26, 26, 'スポット26', 'assets/badges/spot_26.png'),
  (27, 27, 'スポット27', 'assets/badges/spot_27.png'),
  (28, 28, 'スポット28', 'assets/badges/spot_28.png'),
  (29, 29, 'スポット29', 'assets/badges/spot_29.png'),
  (30, 30, 'スポット30', 'assets/badges/spot_30.png'),
  (31, 31, 'スポット31', 'assets/badges/spot_31.png'),
  (32, 32, 'スポット32', 'assets/badges/spot_32.png'),
  (33, 33, 'スポット33', 'assets/badges/spot_33.png'),
  (34, 34, 'スポット34', 'assets/badges/spot_34.png'),
  (35, 35, 'スポット35', 'assets/badges/spot_35.png'),
  (36, 36, 'スポット36', 'assets/badges/spot_36.png'),
  (37, 37, 'スポット37', 'assets/badges/spot_37.png'),
  (38, 38, 'スポット38', 'assets/badges/spot_38.png'),
  (39, 39, 'スポット39', 'assets/badges/spot_39.png');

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