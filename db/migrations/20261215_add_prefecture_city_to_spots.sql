-- ============================================================================
-- マイグレーション: spots テーブルへの prefecture / city カラム追加（U3）
-- 対象テーブル: spots（全104件に都道府県・市区町村データを反映）
-- 作成日: 2026-12-15
--
-- 【適用手順と注意事項】
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
--    （※過去に未指定で実行し文字化け事故が発生したため厳守）
-- 4. 実行例:
--    mysql --default-character-set=utf8mb4 -u <user> -p <database> < db/migrations/20261215_add_prefecture_city_to_spots.sql
-- ============================================================================

SET NAMES utf8mb4;

ALTER TABLE spots
  ADD COLUMN prefecture VARCHAR(20) DEFAULT NULL COMMENT '都道府県名',
  ADD COLUMN city VARCHAR(50) DEFAULT NULL COMMENT '市区町村名（政令市は区まで）';

START TRANSACTION;

UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=1;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=2;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=3;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=4;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=5;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=6;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=7;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=8;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=9;
UPDATE spots SET prefecture='兵庫県', city='神戸市灘区' WHERE id=10;
UPDATE spots SET prefecture='兵庫県', city='神戸市灘区' WHERE id=11;
UPDATE spots SET prefecture='兵庫県', city='神戸市北区' WHERE id=12;
UPDATE spots SET prefecture='兵庫県', city='神戸市須磨区' WHERE id=13;
UPDATE spots SET prefecture='兵庫県', city='神戸市灘区' WHERE id=14;
UPDATE spots SET prefecture='兵庫県', city='神戸市灘区' WHERE id=15;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=16;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=17;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=18;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=19;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=20;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=21;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=22;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=23;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=24;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=25;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=26;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=27;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=28;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=29;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=30;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=31;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=32;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=33;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=34;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=35;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=36;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=37;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=38;
UPDATE spots SET prefecture='兵庫県', city='神戸市中央区' WHERE id=39;
UPDATE spots SET prefecture='兵庫県', city='神戸市垂水区' WHERE id=40;
UPDATE spots SET prefecture='兵庫県', city='西宮市' WHERE id=41;
UPDATE spots SET prefecture='大阪府', city='大阪市港区' WHERE id=42;
UPDATE spots SET prefecture='大阪府', city='大阪市中央区' WHERE id=43;
UPDATE spots SET prefecture='大阪府', city='大阪市浪速区' WHERE id=44;
UPDATE spots SET prefecture='大阪府', city='大阪市中央区' WHERE id=45;
UPDATE spots SET prefecture='大阪府', city='大阪市北区' WHERE id=46;
UPDATE spots SET prefecture='大阪府', city='大阪市阿倍野区' WHERE id=47;
UPDATE spots SET prefecture='大阪府', city='大阪市此花区' WHERE id=48;
UPDATE spots SET prefecture='兵庫県', city='淡路市' WHERE id=49;
UPDATE spots SET prefecture='兵庫県', city='淡路市' WHERE id=50;
UPDATE spots SET prefecture='兵庫県', city='洲本市' WHERE id=51;
UPDATE spots SET prefecture='兵庫県', city='南あわじ市' WHERE id=52;
UPDATE spots SET prefecture='兵庫県', city='南あわじ市' WHERE id=53;
UPDATE spots SET prefecture='大阪府', city='大阪市北区' WHERE id=54;
UPDATE spots SET prefecture='大阪府', city='大阪市北区' WHERE id=55;
UPDATE spots SET prefecture='大阪府', city='大阪市北区' WHERE id=56;
UPDATE spots SET prefecture='大阪府', city='大阪市北区' WHERE id=57;
UPDATE spots SET prefecture='大阪府', city='大阪市北区' WHERE id=58;
UPDATE spots SET prefecture='大阪府', city='大阪市中央区' WHERE id=59;
UPDATE spots SET prefecture='大阪府', city='大阪市浪速区' WHERE id=60;
UPDATE spots SET prefecture='大阪府', city='大阪市浪速区' WHERE id=61;
UPDATE spots SET prefecture='大阪府', city='大阪市天王寺区' WHERE id=62;
UPDATE spots SET prefecture='大阪府', city='大阪市港区' WHERE id=63;
UPDATE spots SET prefecture='大阪府', city='吹田市' WHERE id=64;
UPDATE spots SET prefecture='大阪府', city='吹田市' WHERE id=65;
UPDATE spots SET prefecture='大阪府', city='堺市堺区' WHERE id=66;
UPDATE spots SET prefecture='兵庫県', city='尼崎市' WHERE id=67;
UPDATE spots SET prefecture='兵庫県', city='尼崎市' WHERE id=68;
UPDATE spots SET prefecture='兵庫県', city='尼崎市' WHERE id=69;
UPDATE spots SET prefecture='兵庫県', city='西宮市' WHERE id=70;
UPDATE spots SET prefecture='兵庫県', city='西宮市' WHERE id=71;
UPDATE spots SET prefecture='兵庫県', city='西宮市' WHERE id=72;
UPDATE spots SET prefecture='兵庫県', city='西宮市' WHERE id=73;
UPDATE spots SET prefecture='兵庫県', city='西宮市' WHERE id=74;
UPDATE spots SET prefecture='兵庫県', city='明石市' WHERE id=75;
UPDATE spots SET prefecture='兵庫県', city='高砂市' WHERE id=76;
UPDATE spots SET prefecture='兵庫県', city='姫路市' WHERE id=77;
UPDATE spots SET prefecture='兵庫県', city='姫路市' WHERE id=78;
UPDATE spots SET prefecture='兵庫県', city='姫路市' WHERE id=79;
UPDATE spots SET prefecture='兵庫県', city='赤穂市' WHERE id=80;
UPDATE spots SET prefecture='京都府', city='京都市東山区' WHERE id=81;
UPDATE spots SET prefecture='京都府', city='京都市伏見区' WHERE id=82;
UPDATE spots SET prefecture='京都府', city='京都市北区' WHERE id=83;
UPDATE spots SET prefecture='京都府', city='京都市右京区' WHERE id=84;
UPDATE spots SET prefecture='京都府', city='京都市左京区' WHERE id=85;
UPDATE spots SET prefecture='京都府', city='宇治市' WHERE id=86;
UPDATE spots SET prefecture='京都府', city='京都市中京区' WHERE id=87;
UPDATE spots SET prefecture='京都府', city='宮津市' WHERE id=88;
UPDATE spots SET prefecture='京都府', city='京都市東山区' WHERE id=89;
UPDATE spots SET prefecture='京都府', city='京都市左京区' WHERE id=90;
UPDATE spots SET prefecture='京都府', city='京都市東山区' WHERE id=91;
UPDATE spots SET prefecture='京都府', city='京都市南区' WHERE id=92;
UPDATE spots SET prefecture='京都府', city='京都市東山区' WHERE id=93;
UPDATE spots SET prefecture='京都府', city='京都市右京区' WHERE id=94;
UPDATE spots SET prefecture='京都府', city='京都市左京区' WHERE id=95;
UPDATE spots SET prefecture='京都府', city='京都市中京区' WHERE id=96;
UPDATE spots SET prefecture='京都府', city='京都市上京区' WHERE id=97;
UPDATE spots SET prefecture='京都府', city='与謝郡伊根町' WHERE id=98;
UPDATE spots SET prefecture='奈良県', city='奈良市' WHERE id=99;
UPDATE spots SET prefecture='奈良県', city='奈良市' WHERE id=100;
UPDATE spots SET prefecture='奈良県', city='生駒郡斑鳩町' WHERE id=101;
UPDATE spots SET prefecture='奈良県', city='奈良市' WHERE id=102;
UPDATE spots SET prefecture='奈良県', city='奈良市' WHERE id=103;
UPDATE spots SET prefecture='奈良県', city='吉野郡吉野町' WHERE id=104;

COMMIT;

-- ============================================================================
-- 適用後の検証用クエリ（必要に応じてコメントを外して実行）
-- ============================================================================
-- 1. prefecture / city が NULL の件数（期待値: 0）
-- SELECT COUNT(*) AS null_count FROM spots WHERE prefecture IS NULL OR city IS NULL;

-- 2. 都道府県別件数（期待値: 兵庫県 60, 大阪府 20, 京都府 18, 奈良県 6 / 合計 104）
-- SELECT prefecture, COUNT(*) AS cnt FROM spots GROUP BY prefecture ORDER BY cnt DESC;
-- SELECT COUNT(*) AS total_count FROM spots;
