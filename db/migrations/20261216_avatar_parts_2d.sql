-- ============================================================================
-- マイグレーション: アバター2D全身＋部位別レイヤー着せ替えテーブル追加・初期カタログ投入
-- 対象テーブル: avatar_parts, user_unlocked_parts, user_avatar_parts
-- 作成日: 2026-12-16
--
-- 【適用手順と注意事項】
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
-- 4. 実行例:
--    mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261216_avatar_parts_2d.sql
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS avatar_parts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  slot VARCHAR(16) NOT NULL,
  image_front VARCHAR(255) NULL,
  image_right VARCHAR(255) NULL,
  image_back VARCHAR(255) NULL,
  image_left VARCHAR(255) NULL,
  unlock_type VARCHAR(16) NOT NULL DEFAULT 'initial',
  unlock_value INT NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_avatar_parts_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_unlocked_parts (
  user_id BIGINT NOT NULL,
  part_id INT UNSIGNED NOT NULL,
  unlocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, part_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_avatar_parts (
  user_id BIGINT NOT NULL,
  slot VARCHAR(16) NOT NULL,
  part_id INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, slot)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO avatar_parts (
  code,
  name,
  slot,
  image_front,
  image_right,
  image_back,
  image_left,
  unlock_type,
  unlock_value,
  sort_order
)
VALUES
  ('tops_tabi',         'たびびとのシャツ',           'tops',      'assets/avatar_parts/tops_tabi_front.png', 'assets/avatar_parts/tops_tabi_right.png', 'assets/avatar_parts/tops_tabi_back.png', 'assets/avatar_parts/tops_tabi_left.png', 'initial',     0,  10),
  ('tops_explorer',     '探検家ベスト',               'tops',      'assets/avatar_parts/tops_explorer_front.png', 'assets/avatar_parts/tops_explorer_right.png', 'assets/avatar_parts/tops_explorer_back.png', 'assets/avatar_parts/tops_explorer_left.png', 'level',       3,  20),
  ('tops_sailor',       '港町のセーラー風トップス',   'tops',      'assets/avatar_parts/tops_sailor_front.png', 'assets/avatar_parts/tops_sailor_right.png', 'assets/avatar_parts/tops_sailor_back.png', 'assets/avatar_parts/tops_sailor_left.png', 'level',       5,  30),
  ('tops_shrine',       '神社の法被',                 'tops',      'assets/avatar_parts/tops_shrine_front.png', 'assets/avatar_parts/tops_shrine_right.png', 'assets/avatar_parts/tops_shrine_back.png', 'assets/avatar_parts/tops_shrine_left.png', 'level',       8,  40),
  ('tops_castle',       '城下町の羽織',               'tops',      'assets/avatar_parts/tops_castle_front.png', 'assets/avatar_parts/tops_castle_right.png', 'assets/avatar_parts/tops_castle_back.png', 'assets/avatar_parts/tops_castle_left.png', 'level',       12, 50),
  ('bottoms_tabi',      'たびびとのズボン',           'bottoms',   'assets/avatar_parts/bottoms_tabi_front.png', 'assets/avatar_parts/bottoms_tabi_right.png', 'assets/avatar_parts/bottoms_tabi_back.png', 'assets/avatar_parts/bottoms_tabi_left.png', 'initial',     0,  10),
  ('bottoms_cargo',     '探検家カーゴパンツ',         'bottoms',   'assets/avatar_parts/bottoms_cargo_front.png', 'assets/avatar_parts/bottoms_cargo_right.png', 'assets/avatar_parts/bottoms_cargo_back.png', 'assets/avatar_parts/bottoms_cargo_left.png', 'level',       3,  20),
  ('bottoms_port',      '港町ハーフパンツ',           'bottoms',   'assets/avatar_parts/bottoms_port_front.png', 'assets/avatar_parts/bottoms_port_right.png', 'assets/avatar_parts/bottoms_port_back.png', 'assets/avatar_parts/bottoms_port_left.png', 'badge_count', 10, 30),
  ('bottoms_master',    '旅の達人のロングパンツ',     'bottoms',   'assets/avatar_parts/bottoms_master_front.png', 'assets/avatar_parts/bottoms_master_right.png', 'assets/avatar_parts/bottoms_master_back.png', 'assets/avatar_parts/bottoms_master_left.png', 'level',       16, 40),
  ('shoes_tabi',        'たびびとの靴',               'shoes',     'assets/avatar_parts/shoes_tabi_front.png', 'assets/avatar_parts/shoes_tabi_right.png', 'assets/avatar_parts/shoes_tabi_back.png', 'assets/avatar_parts/shoes_tabi_left.png', 'initial',     0,  10),
  ('shoes_boots',       '探検家ブーツ',               'shoes',     'assets/avatar_parts/shoes_boots_front.png', 'assets/avatar_parts/shoes_boots_right.png', 'assets/avatar_parts/shoes_boots_back.png', 'assets/avatar_parts/shoes_boots_left.png', 'level',       5,  20),
  ('shoes_tabi_shrine', '神社の足袋風スニーカー',     'shoes',     'assets/avatar_parts/shoes_tabi_shrine_front.png', 'assets/avatar_parts/shoes_tabi_shrine_right.png', 'assets/avatar_parts/shoes_tabi_shrine_back.png', 'assets/avatar_parts/shoes_tabi_shrine_left.png', 'badge_count', 30, 30),
  ('shoes_trekking',    '達人のトレッキングシューズ', 'shoes',     'assets/avatar_parts/shoes_trekking_front.png', 'assets/avatar_parts/shoes_trekking_right.png', 'assets/avatar_parts/shoes_trekking_back.png', 'assets/avatar_parts/shoes_trekking_left.png', 'level',       16, 40),
  ('hat_explorer',      '探検家ハット',               'hat',       'assets/avatar_parts/hat_explorer_front.png', 'assets/avatar_parts/hat_explorer_right.png', 'assets/avatar_parts/hat_explorer_back.png', 'assets/avatar_parts/hat_explorer_left.png', 'level',       8,  10),
  ('hat_festival',      '祭りの鉢巻',                 'hat',       'assets/avatar_parts/hat_festival_front.png', 'assets/avatar_parts/hat_festival_right.png', 'assets/avatar_parts/hat_festival_back.png', 'assets/avatar_parts/hat_festival_left.png', 'gacha',       0,  20),
  ('hat_snow',          '雪国のニット帽',             'hat',       'assets/avatar_parts/hat_snow_front.png', 'assets/avatar_parts/hat_snow_right.png', 'assets/avatar_parts/hat_snow_back.png', 'assets/avatar_parts/hat_snow_left.png', 'gacha',       0,  30),
  ('acc_backpack',      'たびびとのリュック',         'accessory', 'assets/avatar_parts/acc_backpack_front.png', 'assets/avatar_parts/acc_backpack_right.png', 'assets/avatar_parts/acc_backpack_back.png', 'assets/avatar_parts/acc_backpack_left.png', 'initial',     0,  10),
  ('acc_starmuffler',   '星空のマフラー',             'accessory', 'assets/avatar_parts/acc_starmuffler_front.png', 'assets/avatar_parts/acc_starmuffler_right.png', 'assets/avatar_parts/acc_starmuffler_back.png', 'assets/avatar_parts/acc_starmuffler_left.png', 'gacha',       0,  20),
  ('acc_camera',        'コレクターのカメラ',         'accessory', 'assets/avatar_parts/acc_camera_front.png', 'assets/avatar_parts/acc_camera_right.png', 'assets/avatar_parts/acc_camera_back.png', 'assets/avatar_parts/acc_camera_left.png', 'badge_count', 80, 30),
  ('hair_tabi',         'たびびとの髪',               'hair',      NULL,                                              NULL, NULL, NULL, 'initial',     0,  10),
  ('hair_short',        '爽やかショート',             'hair',      'assets/avatar_parts/hair_short_front.png', 'assets/avatar_parts/hair_short_right.png', 'assets/avatar_parts/hair_short_back.png', 'assets/avatar_parts/hair_short_left.png', 'level',       12, 20),
  ('hair_starlong',     '星空のロング',               'hair',      'assets/avatar_parts/hair_starlong_front.png', 'assets/avatar_parts/hair_starlong_right.png', 'assets/avatar_parts/hair_starlong_back.png', 'assets/avatar_parts/hair_starlong_left.png', 'gacha',       0,  30)
ON DUPLICATE KEY UPDATE
  name         = VALUES(name),
  slot         = VALUES(slot),
  image_front  = VALUES(image_front),
  image_right  = VALUES(image_right),
  image_back   = VALUES(image_back),
  image_left   = VALUES(image_left),
  unlock_type  = VALUES(unlock_type),
  unlock_value = VALUES(unlock_value),
  sort_order   = VALUES(sort_order);

-- 旧ガチャ衣装所持者の引き継ぎ（旧テーブルが存在する場合のみ実行）
SET @has_legacy_avatar_tables := (
  SELECT COUNT(*)
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name IN ('avatars', 'user_unlocked_avatars')
);

SET @migrate_gacha_parts_sql := IF(
  @has_legacy_avatar_tables = 2,
  'INSERT IGNORE INTO user_unlocked_parts (user_id, part_id)
   SELECT uua.user_id, ap.id
   FROM user_unlocked_avatars uua
   INNER JOIN avatars a ON a.id = uua.avatar_id
   INNER JOIN avatar_parts ap
     ON (a.code = ''gacha_star'' AND ap.code IN (''hair_starlong'', ''acc_starmuffler''))
     OR (a.code = ''gacha_festival'' AND ap.code = ''hat_festival'')
     OR (a.code = ''gacha_snow'' AND ap.code = ''hat_snow'')',
  'SELECT 1'
);

PREPARE stmt_migrate_gacha_parts FROM @migrate_gacha_parts_sql;
EXECUTE stmt_migrate_gacha_parts;
DEALLOCATE PREPARE stmt_migrate_gacha_parts;
