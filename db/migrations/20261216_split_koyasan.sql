-- ============================================================
-- 2026-12-16 高野山（金剛峯寺・奥之院）の分割
-- （併記スポット是正PRに同梱。PRマージ後にステージング→本番の順で適用すること）
-- 適用前提:
--   - quizzes.source_url カラム追加（20261216_add_quiz_source_url.sql）が適用済みであること
--   - 適用前に spots / quizzes / badge のバックアップを取得すること
--   - mysql クライアントは --default-character-set=utf8mb4 で接続すること
-- 内容:
--   1. スポット107「高野山（金剛峯寺・奥之院）」を「高野山 金剛峯寺」に改名し、ピンを金剛峯寺の正門・主殿へ是正
--      ※ 従来のピンは壇上伽藍（根本大塔付近）にあり、金剛峯寺の主殿から約390m西だった
--   2. スポット130「高野山 奥之院」を新規追加（ピン＝弘法大師御廟）
--      ※ ID 129 は PR #225（伊勢神宮 外宮）が使用予定のため、130 を採番
--   3. 奥之院の聖域クイズ（旧107-Q1）を130-Q1へ移設（クイズIDとユーザーの回答履歴を保持）
--   4. 柳の間クイズ（旧107-Q2）を107-Q1へ繰り上げ
--   5. 金剛峯寺・奥之院に新規クイズを各1問追加し、source_url を設定
--   6. badge テーブルの 107 を改名し、130 を追加
--   7. バッジ画像（リポジトリ側で実施）: spot_107.png は金剛峯寺（根本大塔）の新規絵柄に差し替え、
--      従来の spot_107.png（奥之院参道の絵柄）は spot_130.png として奥之院へ移す
-- ============================================================

SET NAMES utf8mb4;
START TRANSACTION;

-- 1. 金剛峯寺（既存ID 107を維持。ユーザーのバッジ取得状況はスポット107に残る）
UPDATE spots
   SET name = '高野山 金剛峯寺',
       description = '高野山真言宗の総本山で、弘法大師空海が開いた真言密教の根本道場。正門を入った先に主殿が建ち、国内最大級の石庭「蟠龍庭」や、豊臣秀次ゆかりの「柳の間」が残されています。',
       latitude = 34.2140830,
       longitude = 135.5841700,
       badge_name = '高野山 金剛峯寺 バッジ'
 WHERE id = 107;

-- 2. 奥之院（新規ID 130）
INSERT INTO spots (id, name, description, category, latitude, longitude, checkin_radius_m, badge_name, badge_image_url, prefecture, city)
VALUES (130, '高野山 奥之院',
        '弘法大師空海が入定した御廟がある聖地。一の橋から約2kmの参道には樹齢数百年を超える杉木立と20万基を超える墓碑・供養塔が並び、御廟では今も毎日2回、食事を届ける生身供が行われています。',
        '神社仏閣', 34.2230319, 135.6057410, 50, '高野山 奥之院 バッジ', 'assets/badges/spot_130.png', '和歌山県', '伊都郡高野町');

-- 3. 奥之院クイズの移設（削除・再登録ではなくUPDATEで移すため、クイズIDと回答履歴が保持される）
UPDATE quizzes SET spot_id = 130, question_order = 1 WHERE spot_id = 107 AND question_order = 1;

-- 4. 柳の間クイズの繰り上げ（107のQ2→Q1）
UPDATE quizzes SET question_order = 1 WHERE spot_id = 107 AND question_order = 2;

-- 5. 新規クイズ（金剛峯寺: 蟠龍庭／奥之院: 生身供）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order) VALUES
  (107, '金剛峯寺の境内にある石庭「蟠龍庭（ばんりゅうてい）」は、国内最大級の石庭として知られています。その広さはおよそ何平方メートルでしょう？',
   '約2,340平方メートル', '約1,200平方メートル', '約3,500平方メートル', '約980平方メートル', 1,
   '蟠龍庭は弘法大師御入定1150年の御遠忌に際して造られた石庭で、広さは2,340平方メートルと国内最大級を誇ります。雲海を表す京都の白川砂の上に、四国産の花崗岩を配して、雌雄一対の龍が奥殿を守る姿が表現されています。', 2),
  (130, '奥之院では、弘法大師空海が今も御廟で瞑想を続けているという信仰から、毎日2回、御廟へ食事を届ける儀式が行われています。この儀式を何というでしょう？',
   '生身供（しょうじんぐ）', '施餓鬼（せがき）', '御影供（みえく）', '万灯会（まんとうえ）', 1,
   '生身供は、入定後も生き続けるとされる弘法大師へ食事をお供えする儀式です。御供所で調えられた食事が、毎朝6時と午前10時30分に僧侶によって御廟へ運ばれ、1200年近く一日も欠かさず続けられています。', 2);

UPDATE quizzes SET source_url = 'https://www.koyasan.or.jp/sp/kongobuji/jinai.html' WHERE spot_id = 107 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.fudouin.or.jp/zen_odaishisama_16.html' WHERE spot_id = 130 AND question_order = 2;

-- 6. badge テーブル
UPDATE badge SET spot_name = '高野山 金剛峯寺' WHERE id = 107;
INSERT INTO badge (id, spot_name, file_name, image_path) VALUES (130, '高野山 奥之院', 'spot_130.png', 'assets/badges/spot_130.png');

COMMIT;
