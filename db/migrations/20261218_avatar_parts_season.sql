-- ============================================================================
-- マイグレーション: クリスマス系パーツ6点を12月限定（season）に変更（Issue #316）
-- 対象テーブル: avatar_parts
-- 作成日: 2026-12-18
-- 適用順序: ステージング → 本番。適用前にバックアップ取得。
-- 前提: 20261218_avatar_parts_winter.sql 適用済みであること。
-- 仕様: unlock_type='season', unlock_value=12 のパーツは、Asia/Tokyoで
--       12月の間だけ選択可（list.php / select.php で判定）。
--       期間外に着用中だったパーツはそのまま残る（自動では外れない）。
-- ============================================================================

SET NAMES utf8mb4;

UPDATE avatar_parts
SET unlock_type = 'season', unlock_value = 12
WHERE code IN (
  'tops_wintersweater',
  'bottoms_snow',
  'shoes_santa',
  'hat_santa',
  'acc_christmasmuffler',
  'hair_silver'
);
