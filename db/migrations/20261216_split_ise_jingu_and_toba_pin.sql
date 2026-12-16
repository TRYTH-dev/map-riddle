-- ============================================================
-- 2026-12-16 伊勢神宮（内宮・外宮）の分割＋鳥羽水族館ピン是正
-- （併記スポット是正PRに同梱。PRマージ後にステージング→本番の順で適用すること）
-- 適用前提:
--   - quizzes.source_url カラム追加（20261216_add_quiz_source_url.sql）が適用済みであること
--   - 適用前に spots / quizzes / badge のバックアップを取得すること
--   - mysql クライアントは --default-character-set=utf8mb4 で接続すること
-- 内容:
--   1. スポット120「伊勢神宮（内宮・外宮）」を「伊勢神宮 内宮」に改名し、ピンを宇治橋（内宮入口）へ是正
--      ※ 従来のピンは正宮の社殿上（立入不可）にあった
--   2. スポット129「伊勢神宮 外宮」を新規追加（ピン＝外宮正宮）
--   3. 外宮の主祭神クイズ（旧120-Q2）を129-Q1へ移設（クイズIDとユーザーの回答履歴を保持）
--   4. 内宮・外宮に新規クイズを各1問追加し、source_url を設定
--   5. badge テーブルの 120 を改名し、129 を追加
--   6. スポット123「鳥羽水族館」のピンを建物海側の端（護岸上）から入口側へ是正
-- ============================================================

SET NAMES utf8mb4;
START TRANSACTION;

-- 1. 内宮（既存ID 120を維持。ユーザーのバッジ取得状況はスポット120に残る）
UPDATE spots
   SET name = '伊勢神宮 内宮',
       description = '天照大御神を祀る皇大神宮（内宮）。五十鈴川のほとりに鎮座し、宇治橋を渡った先に広がる神域には、正宮や荒祭宮をはじめとする別宮が点在します。',
       latitude = 34.4587258,
       longitude = 136.7232465,
       badge_name = '伊勢神宮 内宮 バッジ'
 WHERE id = 120;

-- 2. 外宮（新規ID 129）
INSERT INTO spots (id, name, description, category, latitude, longitude, checkin_radius_m, badge_name, badge_image_url, prefecture, city)
VALUES (129, '伊勢神宮 外宮',
        '衣食住の神・豊受大御神を祀る豊受大神宮（外宮）。天照大御神の食事を司る御饌都神（みけつかみ）として丹波国から迎えられた神で、古くから内宮に先立って外宮から参拝する習わしがあります。',
        '神社仏閣', 34.4872361, 136.7029250, 50, '伊勢神宮 外宮 バッジ', 'assets/badges/spot_129.png', '三重県', '伊勢市');

-- 3. 外宮クイズの移設（削除・再登録ではなくUPDATEで移すため、クイズIDと回答履歴が保持される）
UPDATE quizzes SET spot_id = 129, question_order = 1 WHERE spot_id = 120 AND question_order = 2;

-- 4. 新規クイズ（内宮: 宇治橋の大鳥居／外宮: 多賀宮）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order) VALUES
  (120, '内宮の入口に架かる宇治橋の両側に立つ大鳥居は、正殿で役目を終えた何の古材から作られているでしょう？',
   '正殿の棟持柱（むなもちばしら）', '旧宇治橋の橋板', '神楽殿の大黒柱', '宝物殿の御扉', 1,
   '宇治橋の大鳥居は、正殿の棟持柱（むなもちばしら）の古材から作られます。内側（東）の鳥居には内宮正殿の、外側（西）の鳥居には外宮正殿の棟持柱が用いられます。', 2),
  (129, '外宮の別宮の中で最も格式の高い第一別宮で、豊受大御神の荒魂（あらみたま）を祀る宮はどこでしょう？',
   '多賀宮（たかのみや）', '土宮（つちのみや）', '風宮（かぜのみや）', '月夜見宮（つきよみのみや）', 1,
   '多賀宮は外宮の第一別宮で、正宮の南方にある檜尾山（ひのきおやま）の丘の上に鎮座し、豊受大御神荒魂を祀ります。正宮前から98段の石段を上った先にあります。', 2);

UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/宇治橋_(伊勢市)' WHERE spot_id = 120 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/多賀宮' WHERE spot_id = 129 AND question_order = 2;

-- 5. badge テーブル
UPDATE badge SET spot_name = '伊勢神宮 内宮' WHERE id = 120;
INSERT INTO badge (id, spot_name, file_name, image_path) VALUES (129, '伊勢神宮 外宮', 'spot_129.png', 'assets/badges/spot_129.png');

-- 6. 鳥羽水族館ピン是正（34.4815280, 136.8457780 → 34.4816650, 136.8454900）
UPDATE spots SET latitude = 34.4816650, longitude = 136.8454900 WHERE id = 123;

COMMIT;
