-- ============================================================================
-- マイグレーション: アバター着せ替えパーツ追加（色違い50点、Issue #316）
-- 対象テーブル: avatar_parts（slotでカテゴリ分類: tops/bottoms/shoes/hat/accessory/hair）
-- 作成日: 2026-12-18
-- 適用順序: ステージング → 本番。適用前にバックアップ取得。
-- 画像（html/assets/avatar_parts/ の新規200枚）がデプロイ済みであること。
-- ============================================================================

SET NAMES utf8mb4;

INSERT INTO avatar_parts (
  code, name, slot, image_front, image_right, image_back, image_left,
  unlock_type, unlock_value, sort_order
)
VALUES
  ('tops_portblue', '港の青いシャツ', 'tops', 'assets/avatar_parts/tops_portblue_front.png', 'assets/avatar_parts/tops_portblue_right.png', 'assets/avatar_parts/tops_portblue_back.png', 'assets/avatar_parts/tops_portblue_left.png', 'level', 2, 110),
  ('tops_forest', '森の緑のシャツ', 'tops', 'assets/avatar_parts/tops_forest_front.png', 'assets/avatar_parts/tops_forest_right.png', 'assets/avatar_parts/tops_forest_back.png', 'assets/avatar_parts/tops_forest_left.png', 'level', 3, 120),
  ('tops_sunset', '夕焼けオレンジシャツ', 'tops', 'assets/avatar_parts/tops_sunset_front.png', 'assets/avatar_parts/tops_sunset_right.png', 'assets/avatar_parts/tops_sunset_back.png', 'assets/avatar_parts/tops_sunset_left.png', 'level', 4, 130),
  ('tops_sakura', '桜ピンクのシャツ', 'tops', 'assets/avatar_parts/tops_sakura_front.png', 'assets/avatar_parts/tops_sakura_right.png', 'assets/avatar_parts/tops_sakura_back.png', 'assets/avatar_parts/tops_sakura_left.png', 'badge_count', 15, 140),
  ('tops_night', '夜空のパープルシャツ', 'tops', 'assets/avatar_parts/tops_night_front.png', 'assets/avatar_parts/tops_night_right.png', 'assets/avatar_parts/tops_night_back.png', 'assets/avatar_parts/tops_night_left.png', 'level', 9, 150),
  ('tops_explorer_red', '探検家レッドベスト', 'tops', 'assets/avatar_parts/tops_explorer_red_front.png', 'assets/avatar_parts/tops_explorer_red_right.png', 'assets/avatar_parts/tops_explorer_red_back.png', 'assets/avatar_parts/tops_explorer_red_left.png', 'level', 7, 160),
  ('tops_sailor_pink', '桜色セーラートップス', 'tops', 'assets/avatar_parts/tops_sailor_pink_front.png', 'assets/avatar_parts/tops_sailor_pink_right.png', 'assets/avatar_parts/tops_sailor_pink_back.png', 'assets/avatar_parts/tops_sailor_pink_left.png', 'level', 10, 170),
  ('tops_shrine_blue', '青の法被', 'tops', 'assets/avatar_parts/tops_shrine_blue_front.png', 'assets/avatar_parts/tops_shrine_blue_right.png', 'assets/avatar_parts/tops_shrine_blue_back.png', 'assets/avatar_parts/tops_shrine_blue_left.png', 'badge_count', 45, 180),
  ('tops_castle_gold', '金の羽織', 'tops', 'assets/avatar_parts/tops_castle_gold_front.png', 'assets/avatar_parts/tops_castle_gold_right.png', 'assets/avatar_parts/tops_castle_gold_back.png', 'assets/avatar_parts/tops_castle_gold_left.png', 'badge_count', 90, 190),
  ('bottoms_black', '黒のスキニーパンツ', 'bottoms', 'assets/avatar_parts/bottoms_black_front.png', 'assets/avatar_parts/bottoms_black_right.png', 'assets/avatar_parts/bottoms_black_back.png', 'assets/avatar_parts/bottoms_black_left.png', 'level', 2, 110),
  ('bottoms_beige', 'ベージュのチノパン', 'bottoms', 'assets/avatar_parts/bottoms_beige_front.png', 'assets/avatar_parts/bottoms_beige_right.png', 'assets/avatar_parts/bottoms_beige_back.png', 'assets/avatar_parts/bottoms_beige_left.png', 'level', 3, 120),
  ('bottoms_red', '赤のパンツ', 'bottoms', 'assets/avatar_parts/bottoms_red_front.png', 'assets/avatar_parts/bottoms_red_right.png', 'assets/avatar_parts/bottoms_red_back.png', 'assets/avatar_parts/bottoms_red_left.png', 'level', 7, 130),
  ('bottoms_green', '緑のカーゴパンツ', 'bottoms', 'assets/avatar_parts/bottoms_green_front.png', 'assets/avatar_parts/bottoms_green_right.png', 'assets/avatar_parts/bottoms_green_back.png', 'assets/avatar_parts/bottoms_green_left.png', 'level', 10, 140),
  ('bottoms_white', '白のワイドパンツ', 'bottoms', 'assets/avatar_parts/bottoms_white_front.png', 'assets/avatar_parts/bottoms_white_right.png', 'assets/avatar_parts/bottoms_white_back.png', 'assets/avatar_parts/bottoms_white_left.png', 'badge_count', 25, 150),
  ('bottoms_purple', '紫のパンツ', 'bottoms', 'assets/avatar_parts/bottoms_purple_front.png', 'assets/avatar_parts/bottoms_purple_right.png', 'assets/avatar_parts/bottoms_purple_back.png', 'assets/avatar_parts/bottoms_purple_left.png', 'level', 12, 160),
  ('bottoms_port_red', '港町レッドハーフパンツ', 'bottoms', 'assets/avatar_parts/bottoms_port_red_front.png', 'assets/avatar_parts/bottoms_port_red_right.png', 'assets/avatar_parts/bottoms_port_red_back.png', 'assets/avatar_parts/bottoms_port_red_left.png', 'badge_count', 20, 170),
  ('bottoms_cargo_sand', '砂漠のカーゴパンツ', 'bottoms', 'assets/avatar_parts/bottoms_cargo_sand_front.png', 'assets/avatar_parts/bottoms_cargo_sand_right.png', 'assets/avatar_parts/bottoms_cargo_sand_back.png', 'assets/avatar_parts/bottoms_cargo_sand_left.png', 'level', 14, 180),
  ('bottoms_master_gold', '金のロングパンツ', 'bottoms', 'assets/avatar_parts/bottoms_master_gold_front.png', 'assets/avatar_parts/bottoms_master_gold_right.png', 'assets/avatar_parts/bottoms_master_gold_back.png', 'assets/avatar_parts/bottoms_master_gold_left.png', 'badge_count', 100, 190),
  ('shoes_red', '赤いスニーカー', 'shoes', 'assets/avatar_parts/shoes_red_front.png', 'assets/avatar_parts/shoes_red_right.png', 'assets/avatar_parts/shoes_red_back.png', 'assets/avatar_parts/shoes_red_left.png', 'level', 2, 110),
  ('shoes_blue', '青いスニーカー', 'shoes', 'assets/avatar_parts/shoes_blue_front.png', 'assets/avatar_parts/shoes_blue_right.png', 'assets/avatar_parts/shoes_blue_back.png', 'assets/avatar_parts/shoes_blue_left.png', 'level', 3, 120),
  ('shoes_yellow', '黄色いスニーカー', 'shoes', 'assets/avatar_parts/shoes_yellow_front.png', 'assets/avatar_parts/shoes_yellow_right.png', 'assets/avatar_parts/shoes_yellow_back.png', 'assets/avatar_parts/shoes_yellow_left.png', 'level', 6, 130),
  ('shoes_blackboots', '黒いブーツ', 'shoes', 'assets/avatar_parts/shoes_blackboots_front.png', 'assets/avatar_parts/shoes_blackboots_right.png', 'assets/avatar_parts/shoes_blackboots_back.png', 'assets/avatar_parts/shoes_blackboots_left.png', 'level', 11, 140),
  ('shoes_sakura', '桜色の足袋スニーカー', 'shoes', 'assets/avatar_parts/shoes_sakura_front.png', 'assets/avatar_parts/shoes_sakura_right.png', 'assets/avatar_parts/shoes_sakura_back.png', 'assets/avatar_parts/shoes_sakura_left.png', 'badge_count', 40, 150),
  ('shoes_green', '緑のトレッキングシューズ', 'shoes', 'assets/avatar_parts/shoes_green_front.png', 'assets/avatar_parts/shoes_green_right.png', 'assets/avatar_parts/shoes_green_back.png', 'assets/avatar_parts/shoes_green_left.png', 'level', 15, 160),
  ('shoes_purple', '紫のスニーカー', 'shoes', 'assets/avatar_parts/shoes_purple_front.png', 'assets/avatar_parts/shoes_purple_right.png', 'assets/avatar_parts/shoes_purple_back.png', 'assets/avatar_parts/shoes_purple_left.png', 'badge_count', 55, 170),
  ('shoes_gold', '金のトレッキングシューズ', 'shoes', 'assets/avatar_parts/shoes_gold_front.png', 'assets/avatar_parts/shoes_gold_right.png', 'assets/avatar_parts/shoes_gold_back.png', 'assets/avatar_parts/shoes_gold_left.png', 'badge_count', 110, 180),
  ('hat_blueknit', '青いニット帽', 'hat', 'assets/avatar_parts/hat_blueknit_front.png', 'assets/avatar_parts/hat_blueknit_right.png', 'assets/avatar_parts/hat_blueknit_back.png', 'assets/avatar_parts/hat_blueknit_left.png', 'level', 2, 110),
  ('hat_greenknit', '緑のニット帽', 'hat', 'assets/avatar_parts/hat_greenknit_front.png', 'assets/avatar_parts/hat_greenknit_right.png', 'assets/avatar_parts/hat_greenknit_back.png', 'assets/avatar_parts/hat_greenknit_left.png', 'level', 4, 120),
  ('hat_yellowexplorer', '黄色い探検家ハット', 'hat', 'assets/avatar_parts/hat_yellowexplorer_front.png', 'assets/avatar_parts/hat_yellowexplorer_right.png', 'assets/avatar_parts/hat_yellowexplorer_back.png', 'assets/avatar_parts/hat_yellowexplorer_left.png', 'level', 5, 130),
  ('hat_purpleband', '紫の鉢巻', 'hat', 'assets/avatar_parts/hat_purpleband_front.png', 'assets/avatar_parts/hat_purpleband_right.png', 'assets/avatar_parts/hat_purpleband_back.png', 'assets/avatar_parts/hat_purpleband_left.png', 'level', 13, 140),
  ('hat_goldband', '金色の鉢巻', 'hat', 'assets/avatar_parts/hat_goldband_front.png', 'assets/avatar_parts/hat_goldband_right.png', 'assets/avatar_parts/hat_goldband_back.png', 'assets/avatar_parts/hat_goldband_left.png', 'badge_count', 60, 150),
  ('hat_pinkknit', '桜色ニット帽', 'hat', 'assets/avatar_parts/hat_pinkknit_front.png', 'assets/avatar_parts/hat_pinkknit_right.png', 'assets/avatar_parts/hat_pinkknit_back.png', 'assets/avatar_parts/hat_pinkknit_left.png', 'badge_count', 30, 160),
  ('hat_blackexplorer', '黒い探検家ハット', 'hat', 'assets/avatar_parts/hat_blackexplorer_front.png', 'assets/avatar_parts/hat_blackexplorer_right.png', 'assets/avatar_parts/hat_blackexplorer_back.png', 'assets/avatar_parts/hat_blackexplorer_left.png', 'level', 16, 170),
  ('hat_rainbowband', '虹色の鉢巻', 'hat', 'assets/avatar_parts/hat_rainbowband_front.png', 'assets/avatar_parts/hat_rainbowband_right.png', 'assets/avatar_parts/hat_rainbowband_back.png', 'assets/avatar_parts/hat_rainbowband_left.png', 'badge_count', 120, 180),
  ('acc_redbackpack', '赤いリュック', 'accessory', 'assets/avatar_parts/acc_redbackpack_front.png', 'assets/avatar_parts/acc_redbackpack_right.png', 'assets/avatar_parts/acc_redbackpack_back.png', 'assets/avatar_parts/acc_redbackpack_left.png', 'level', 2, 110),
  ('acc_bluebackpack', '青いリュック', 'accessory', 'assets/avatar_parts/acc_bluebackpack_front.png', 'assets/avatar_parts/acc_bluebackpack_right.png', 'assets/avatar_parts/acc_bluebackpack_back.png', 'assets/avatar_parts/acc_bluebackpack_left.png', 'level', 3, 120),
  ('acc_sunsetmuffler', '夕焼け色のマフラー', 'accessory', 'assets/avatar_parts/acc_sunsetmuffler_front.png', 'assets/avatar_parts/acc_sunsetmuffler_right.png', 'assets/avatar_parts/acc_sunsetmuffler_back.png', 'assets/avatar_parts/acc_sunsetmuffler_left.png', 'level', 7, 130),
  ('acc_sakuramuffler', '桜色のマフラー', 'accessory', 'assets/avatar_parts/acc_sakuramuffler_front.png', 'assets/avatar_parts/acc_sakuramuffler_right.png', 'assets/avatar_parts/acc_sakuramuffler_back.png', 'assets/avatar_parts/acc_sakuramuffler_left.png', 'level', 14, 140),
  ('acc_goldcamera', '金色のカメラ', 'accessory', 'assets/avatar_parts/acc_goldcamera_front.png', 'assets/avatar_parts/acc_goldcamera_right.png', 'assets/avatar_parts/acc_goldcamera_back.png', 'assets/avatar_parts/acc_goldcamera_left.png', 'badge_count', 100, 150),
  ('acc_greenbackpack', '緑のリュック', 'accessory', 'assets/avatar_parts/acc_greenbackpack_front.png', 'assets/avatar_parts/acc_greenbackpack_right.png', 'assets/avatar_parts/acc_greenbackpack_back.png', 'assets/avatar_parts/acc_greenbackpack_left.png', 'badge_count', 35, 160),
  ('acc_purplemuffler', '紫のマフラー', 'accessory', 'assets/avatar_parts/acc_purplemuffler_front.png', 'assets/avatar_parts/acc_purplemuffler_right.png', 'assets/avatar_parts/acc_purplemuffler_back.png', 'assets/avatar_parts/acc_purplemuffler_left.png', 'level', 17, 170),
  ('acc_blackcamera', '黒いカメラ', 'accessory', 'assets/avatar_parts/acc_blackcamera_front.png', 'assets/avatar_parts/acc_blackcamera_right.png', 'assets/avatar_parts/acc_blackcamera_back.png', 'assets/avatar_parts/acc_blackcamera_left.png', 'badge_count', 130, 180),
  ('hair_gold', '金髪ショート', 'hair', 'assets/avatar_parts/hair_gold_front.png', 'assets/avatar_parts/hair_gold_right.png', 'assets/avatar_parts/hair_gold_back.png', 'assets/avatar_parts/hair_gold_left.png', 'level', 4, 110),
  ('hair_blue', '青髪ショート', 'hair', 'assets/avatar_parts/hair_blue_front.png', 'assets/avatar_parts/hair_blue_right.png', 'assets/avatar_parts/hair_blue_back.png', 'assets/avatar_parts/hair_blue_left.png', 'level', 8, 120),
  ('hair_pink', 'ピンク髪ショート', 'hair', 'assets/avatar_parts/hair_pink_front.png', 'assets/avatar_parts/hair_pink_right.png', 'assets/avatar_parts/hair_pink_back.png', 'assets/avatar_parts/hair_pink_left.png', 'level', 12, 130),
  ('hair_green', '緑髪ショート', 'hair', 'assets/avatar_parts/hair_green_front.png', 'assets/avatar_parts/hair_green_right.png', 'assets/avatar_parts/hair_green_back.png', 'assets/avatar_parts/hair_green_left.png', 'badge_count', 35, 140),
  ('hair_purplelong', '紫の星空ロング', 'hair', 'assets/avatar_parts/hair_purplelong_front.png', 'assets/avatar_parts/hair_purplelong_right.png', 'assets/avatar_parts/hair_purplelong_back.png', 'assets/avatar_parts/hair_purplelong_left.png', 'badge_count', 80, 150),
  ('hair_red', '赤髪ショート', 'hair', 'assets/avatar_parts/hair_red_front.png', 'assets/avatar_parts/hair_red_right.png', 'assets/avatar_parts/hair_red_back.png', 'assets/avatar_parts/hair_red_left.png', 'level', 6, 160),
  ('hair_sakuralong', '桜色ロング', 'hair', 'assets/avatar_parts/hair_sakuralong_front.png', 'assets/avatar_parts/hair_sakuralong_right.png', 'assets/avatar_parts/hair_sakuralong_back.png', 'assets/avatar_parts/hair_sakuralong_left.png', 'badge_count', 65, 170),
  ('hair_goldlong', '金色ロング', 'hair', 'assets/avatar_parts/hair_goldlong_front.png', 'assets/avatar_parts/hair_goldlong_right.png', 'assets/avatar_parts/hair_goldlong_back.png', 'assets/avatar_parts/hair_goldlong_left.png', 'badge_count', 140, 180)
ON DUPLICATE KEY UPDATE
  name = VALUES(name), slot = VALUES(slot),
  image_front = VALUES(image_front), image_right = VALUES(image_right),
  image_back = VALUES(image_back), image_left = VALUES(image_left),
  unlock_type = VALUES(unlock_type), unlock_value = VALUES(unlock_value),
  sort_order = VALUES(sort_order);
