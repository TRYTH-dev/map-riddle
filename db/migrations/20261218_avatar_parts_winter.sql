-- ============================================================================
-- マイグレーション: アバター着せ替えパーツ追加（冬・クリスマス系6点、Issue #316）
-- 対象テーブル: avatar_parts
-- 作成日: 2026-12-18
--
--
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
-- --default-character-set=utf8mb4 を明示すること。
-- 4. 実行例:
-- mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261218_avatar_parts_winter.sql
-- 5. 画像ファイル（html/assets/avatar_parts/*_wintersweater_* 等24枚）が
-- デプロイ済みであることを確認してから適用すること。
-- ============================================================================

SET NAMES utf8mb4;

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
('tops_wintersweater', '冬の赤いセーター', 'tops', 'assets/avatar_parts/tops_wintersweater_front.png', 'assets/avatar_parts/tops_wintersweater_right.png', 'assets/avatar_parts/tops_wintersweater_back.png', 'assets/avatar_parts/tops_wintersweater_left.png', 'level', 6, 60),
('bottoms_snow', '雪国の白いパンツ', 'bottoms', 'assets/avatar_parts/bottoms_snow_front.png', 'assets/avatar_parts/bottoms_snow_right.png', 'assets/avatar_parts/bottoms_snow_back.png', 'assets/avatar_parts/bottoms_snow_left.png', 'level', 6, 50),
('shoes_santa', 'サンタのブーツ', 'shoes', 'assets/avatar_parts/shoes_santa_front.png', 'assets/avatar_parts/shoes_santa_right.png', 'assets/avatar_parts/shoes_santa_back.png', 'assets/avatar_parts/shoes_santa_left.png', 'badge_count', 20, 50),
('hat_santa', 'サンタ帽', 'hat', 'assets/avatar_parts/hat_santa_front.png', 'assets/avatar_parts/hat_santa_right.png', 'assets/avatar_parts/hat_santa_back.png', 'assets/avatar_parts/hat_santa_left.png', 'initial', 0, 40),
('acc_christmasmuffler', 'クリスマスのマフラー', 'accessory', 'assets/avatar_parts/acc_christmasmuffler_front.png', 'assets/avatar_parts/acc_christmasmuffler_right.png', 'assets/avatar_parts/acc_christmasmuffler_back.png', 'assets/avatar_parts/acc_christmasmuffler_left.png', 'level', 10, 40),
('hair_silver', '銀髪ショート', 'hair', 'assets/avatar_parts/hair_silver_front.png', 'assets/avatar_parts/hair_silver_right.png', 'assets/avatar_parts/hair_silver_back.png', 'assets/avatar_parts/hair_silver_left.png', 'badge_count', 50, 40)
ON DUPLICATE KEY UPDATE
name = VALUES(name),
slot = VALUES(slot),
image_front = VALUES(image_front),
image_right = VALUES(image_right),
image_back = VALUES(image_back),
image_left = VALUES(image_left),
unlock_type = VALUES(unlock_type),
unlock_value = VALUES(unlock_value),
sort_order = VALUES(sort_order);
