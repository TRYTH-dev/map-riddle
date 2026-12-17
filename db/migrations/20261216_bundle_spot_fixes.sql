-- ============================================================
-- 2026-12-16 是正束ね（ピン是正3件＋天保山再定義＋比叡山3分割＋近江八幡2分割＋出典URL一括補完）
-- （データ系PRは同時に1本まで、という運用ルールに沿って1本に束ねた是正PRに同梱。
--   PRマージ後にステージング→本番の順で適用すること）
-- 適用前提:
--   - quizzes.source_url カラム追加（20261216_add_quiz_source_url.sql）が適用済みであること
--   - PR #225（伊勢分割）・PR #226（高野山分割）のマイグレーションが適用済みであること
--   - 適用前に spots / quizzes / badge のバックアップを取得すること
--   - mysql クライアントは --default-character-set=utf8mb4 で接続すること
-- 内容:
--   1. 百舌鳥古墳群（66）のピンを墳丘中心から拝所（南正面の鳥居）へ是正
--   2. 伊根の舟屋（98）のピンを平田地区の舟屋群中心へ是正
--   3. 那智の滝（110）のピンを飛瀧神社拝所へ是正
--   4. 天保山ハーバービレッジ（63）を「天保山大観覧車」へ再定義（名称・紹介文・ピン・クイズ）
--   5. 比叡山延暦寺（116）を東塔として改名し、西塔（131）・横川（132）を新設
--   6. 近江八幡の水郷・八幡堀（117）を八幡堀として改名し、近江八幡の水郷（133）を新設
--   7. クイズ出典URLの一括補完（記録済みの検証済み出典から、NULL のものだけを更新）
-- 結果: スポット 130 → 133件、クイズ 260 → 266問
-- ============================================================

SET NAMES utf8mb4;
START TRANSACTION;

-- ------------------------------------------------------------
-- 1. 百舌鳥古墳群（66）ピン是正
--    旧: 34.5646810, 135.4872340（墳丘中心付近。拝所からチェックイン半径50mを大きく超える）
--    新: 34.5614058, 135.4858054（墳丘南正面の拝所に立つ鳥居。OSM way 1442338832）
--    裏付け: 宮内庁・堺市が案内する拝所は墳丘南側前方部の正面。隣接する宮内庁事務所
--    （OSM）と同一経度上にあり、堺市の石碑所在地とも整合する。
-- ------------------------------------------------------------
UPDATE spots SET latitude = 34.5614058, longitude = 135.4858054 WHERE id = 66;

-- ------------------------------------------------------------
-- 2. 伊根の舟屋（98）ピン是正
--    旧: 35.6721500, 135.2894100（平田地区の舟屋群中心から約435m南東）
--    新: 35.6757220, 135.2874440（Wikipedia「伊根の舟屋」座標＝平田地区の舟屋群中心）
--    裏付け: OSM の伊根浦公園・伊根浦観光案内所が約25m以内にあり、陸側（舟屋が
--    建ち並ぶ岸沿いの公園）であることを地図配置で確認。Googleマップのスポット
--    座標（35.675178, 135.287243）とも約63mで整合する。
-- ------------------------------------------------------------
UPDATE spots SET latitude = 35.6757220, longitude = 135.2874440 WHERE id = 98;

-- ------------------------------------------------------------
-- 3. 那智の滝（110）ピン是正
--    旧: 33.6752800, 135.8877800（滝そのものの位置）
--    新: 33.6747740, 135.8872980（飛瀧神社拝所。OSM node「飛瀧神社拝所」）
--    訪問者が実際に立つ拝所舞台側へ寄せる。滝の座標としては旧ピンも正しいが、
--    チェックインの成立を優先する（矢野さんの承認済み方針）。
-- ------------------------------------------------------------
UPDATE spots SET latitude = 33.6747740, longitude = 135.8872980 WHERE id = 110;

-- ------------------------------------------------------------
-- 4. 天保山ハーバービレッジ（63）→ 天保山大観覧車 へ再定義
--    複合施設としての従来スポットは中核施設の海遊館（スポット42）と重複するため、
--    大観覧車へ一本化する。ピンは観覧車そのもの（OSM way 382746499 の中心、
--    チケット売り場に隣接）へ移す。
-- ------------------------------------------------------------
UPDATE spots
   SET name = '天保山大観覧車',
       description = '高さ112.5m、直径100mを誇る世界最大級の観覧車。1997年の開業当時は世界最大の観覧車でした。一周約15分で大阪湾や明石海峡大橋まで見渡すことができ、夜間は翌日の天気予報を知らせるイルミネーションでも知られます。',
       latitude = 34.6562026,
       longitude = 135.4309705,
       badge_name = '天保山大観覧車 バッジ'
 WHERE id = 63;

UPDATE quizzes
   SET question_text = '天保山大観覧車のイルミネーションは、夜間のライトアップ演出のほか、翌日の何をお知らせする機能があるでしょう？'
 WHERE spot_id = 63 AND question_order = 1;

-- Q2 は海遊館に関する問題だったため、大観覧車の問題へ差し替える
UPDATE quizzes
   SET question_text = '天保山大観覧車の地上からの高さ（全高）はおよそ何メートルでしょう？',
       choice_1 = '約85メートル',
       choice_2 = '約100メートル',
       choice_3 = '約112.5メートル',
       choice_4 = '約150メートル',
       correct_choice = 3,
       explanation = '天保山大観覧車は高さ112.5m、直径100mで、1997年7月12日の開業当時は世界最大の観覧車でした。ゴンドラは8名乗りが60台あり、一周は約15分です。',
       source_url = 'https://ja.wikipedia.org/wiki/天保山大観覧車'
 WHERE spot_id = 63 AND question_order = 2;

UPDATE badge SET spot_name = '天保山大観覧車' WHERE id = 63;

-- ------------------------------------------------------------
-- 5. 比叡山延暦寺の分割（116=東塔として維持、131=西塔、132=横川を新設）
--    ピン根拠: 131 は釈迦堂（OSM way 402074690 の中心）、132 は横川中堂
--    （OSM way 402074701 の中心。yamareco の北緯35度05分48秒・東経135度50分59秒
--    とも約20mで整合）。116 のピンは根本中堂（東塔）で従来どおり。
--    既存クイズ（最澄／不滅の法灯）はどちらも東塔に関する内容のため 116 に残す。
-- ------------------------------------------------------------
UPDATE spots
   SET name = '比叡山延暦寺 東塔',
       description = '天台宗の総本山・延暦寺の中心区域。国宝の根本中堂を中心に堂宇が集まり、最澄が灯して以来1200年以上守り継がれる「不滅の法灯」が今も燃え続けています。',
       badge_name = '比叡山延暦寺 東塔 バッジ'
 WHERE id = 116;

INSERT INTO spots (id, name, description, category, latitude, longitude, checkin_radius_m, badge_name, badge_image_url, prefecture, city)
VALUES (131, '比叡山延暦寺 西塔',
        '東塔から西へ約1km、静かな杉木立に包まれた区域。延暦寺に現存する最古の建築である釈迦堂（転法輪堂）を中心に、弁慶の伝説が残る「にない堂」や、最澄の御廟である浄土院が点在します。',
        '神社仏閣', 35.0742952, 135.8339487, 50, '比叡山延暦寺 西塔 バッジ', 'assets/badges/spot_131.png', '滋賀県', '大津市'),
       (132, '比叡山延暦寺 横川',
        '西塔から北へ約4kmの、静けさに包まれた区域。舞台造りの朱色の本堂・横川中堂を中心に、おみくじゆかりの元三大師堂（四季講堂）などが点在します。',
        '神社仏閣', 35.0968009, 135.8498364, 50, '比叡山延暦寺 横川 バッジ', 'assets/badges/spot_132.png', '滋賀県', '大津市');

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order) VALUES
  (131, '西塔の本堂である釈迦堂（転法輪堂）は、もともと別の寺の金堂だった建物を移築したものです。その寺はどこでしょう？',
   '東大寺', '園城寺（三井寺）', '清水寺', '法隆寺', 2,
   '釈迦堂は、信長の焼き討ちの後、文禄4年（1595年）に豊臣秀吉が園城寺（三井寺）の金堂を移築したもので、延暦寺に現存する最古の建築です。本尊は釈迦如来です。', 1),
  (131, '西塔の常行堂と法華堂は渡り廊下で結ばれ、その姿から「にない堂」と呼ばれます。伝説で、この廊下を天秤棒のように担いだとされる人物は誰でしょう？',
   '坂上田村麻呂', '役行者', '武蔵坊弁慶', '源義経', 3,
   '同形の両堂を渡り廊下で結んだ姿が天秤棒（にない棒）に似ていることから「にない堂」と呼ばれ、武蔵坊弁慶が両堂を担いだという伝説が残っています。', 2),
  (132, '横川の本堂である横川中堂の本尊として祀られているのはどれでしょう？',
   '薬師如来', '釈迦如来', '阿弥陀如来', '聖観音菩薩', 4,
   '横川中堂の本尊は、横川を開いた慈覚大師円仁作と伝えられる聖観音菩薩（国重要文化財）です。お堂は遣唐使船をモデルとした舞台造りで、現在の建物は昭和46年（1971年）に再興されました。', 1),
  (132, '横川の元三大師堂（四季講堂）に祀られている高僧・良源（元三大師）は、現在のおみくじの原型とされる籤（くじ）を考案したと伝えられています。その籤の名前は何でしょう？',
   '観音みくじ', '元三大師みくじ', '天神みくじ', '熊野みくじ', 2,
   '良源（元三大師・慈恵大師）が考案したとされる「元三大師みくじ」は、現在のおみくじの原型といわれています。元三大師堂は、おみくじや魔除けの角大師でも知られています。', 2);

UPDATE quizzes SET source_url = 'https://www.hieizan.or.jp/grounds/saitou.html' WHERE spot_id = 131 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/延暦寺' WHERE spot_id = 131 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.hieizan.or.jp/grounds/yokawa.html' WHERE spot_id = 132 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.hieizan.or.jp/grounds/yokawa.html' WHERE spot_id = 132 AND question_order = 2;

UPDATE badge SET spot_name = '比叡山延暦寺 東塔' WHERE id = 116;
INSERT INTO badge (id, spot_name, file_name, image_path) VALUES
  (131, '比叡山延暦寺 西塔', 'spot_131.png', 'assets/badges/spot_131.png'),
  (132, '比叡山延暦寺 横川', 'spot_132.png', 'assets/badges/spot_132.png');

-- ------------------------------------------------------------
-- 6. 近江八幡の分割（117=八幡堀として維持、133=近江八幡の水郷を新設）
--    ピン根拠: 133 は水郷めぐりの乗船場（近江八幡和船観光協同組合、
--    近江八幡市北之庄町880。OSM node 5588287888）。117 のピンは八幡堀の
--    代表点で従来どおり。既存クイズ2問はどちらも八幡堀に関する内容のため
--    117 に残す。
-- ------------------------------------------------------------
UPDATE spots
   SET name = '八幡堀',
       badge_name = '八幡堀 バッジ'
 WHERE id = 117;

INSERT INTO spots (id, name, description, category, latitude, longitude, checkin_radius_m, badge_name, badge_image_url, prefecture, city)
VALUES (133, '近江八幡の水郷',
        '西の湖を中心とした水郷地帯の玄関口。豊年橋の乗船場から手こぎの和船に乗れば、船頭の櫓と竿さばきでヨシ原の水路を進む「元祖 水郷めぐり」が楽しめます。一帯は国の重要文化的景観の全国第1号に選定されています。',
        '展望・自然', 35.1462292, 136.0935614, 50, '近江八幡の水郷 バッジ', 'assets/badges/spot_133.png', '滋賀県', '近江八幡市');

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order) VALUES
  (133, '近江八幡の水郷は、2006年に国の重要文化的景観に選定されました。この制度の選定として全国で何番目だったでしょう？',
   '全国で第5号', '全国で第1号', '全国で第10号', '全国で第2号', 2,
   '2006年1月26日、西の湖、長命寺川、八幡堀と周辺の葦地が、重要文化的景観選定制度の全国第1号として「近江八幡の水郷」の名称で選定されました。', 1),
  (133, '水郷めぐりの手こぎ和船は、船頭が主にどの道具を使って進めるでしょう？',
   'モーター', '大きな帆', '外輪（水車）', '櫓（ろ）と竿', 4,
   '近江八幡和船観光協同組合の水郷めぐりでは、船頭が櫓と竿を巧みに操りながら手こぎ舟を進め、ヨシ原の広がる水路を巡ります。', 2);

UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/近江八幡の水郷' WHERE spot_id = 133 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.biwako-visitors.jp/spot/detail/163?active=enjoy' WHERE spot_id = 133 AND question_order = 2;

UPDATE badge SET spot_name = '八幡堀' WHERE id = 117;
INSERT INTO badge (id, spot_name, file_name, image_path) VALUES
  (133, '近江八幡の水郷', 'spot_133.png', 'assets/badges/spot_133.png');

-- ------------------------------------------------------------
-- 7. クイズ出典URLの一括補完
--    スポット追加時の記録（状態ファイルの quiz_sources。内容監査で是正済みの
--    URLは是正後の値に更新済み）から、source_url が NULL のクイズだけを補完する。
--    既に設定済みのもの（PR #221・#225・#226 のマイグレーションで設定済みの
--    クイズ、および上記4・5・6で設定したクイズ）は上書きしない。
--    対象外: スポット1〜39のクイズ78問は出典の記録が存在しないため補完しない。
--    スポット63のQ2は上記4で差し替えと同時に設定済みのため対象外。
-- ------------------------------------------------------------
UPDATE quizzes SET source_url = 'https://www.sonbunkinenkan.com/%E5%AD%AB%E6%96%87%E8%A8%98%E5%BF%B5%E9%A4%A8%E3%81%AB%E3%81%A4%E3%81%84%E3%81%A6' WHERE spot_id = 40 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://hyogo-maikopark.jp/facility/f01/' WHERE spot_id = 40 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%A5%BF%E5%AE%AE%E7%A5%9E%E7%A4%BE' WHERE spot_id = 41 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%A5%BF%E5%AE%AE%E7%A5%9E%E7%A4%BE' WHERE spot_id = 41 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B5%B7%E9%81%8A%E9%A4%A8' WHERE spot_id = 42 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.kaiyukan.com/connect/blog/2013/06/post-194.html' WHERE spot_id = 42 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.osakacastle.net/about/history' WHERE spot_id = 43 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.osakacastle.net/about/megalith' WHERE spot_id = 43 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%80%9A%E5%A4%A9%E9%96%A3' WHERE spot_id = 44 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.billiken.jp/about/' WHERE spot_id = 44 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.osaka.lg.jp/kensetsu/page/0000021695.html' WHERE spot_id = 45 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.osaka.lg.jp/kensetsu/page/0000021695.html' WHERE spot_id = 45 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%A2%85%E7%94%B0%E3%82%B9%E3%82%AB%E3%82%A4%E3%83%93%E3%83%AB' WHERE spot_id = 46 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.skybldg.co.jp/observatory/' WHERE spot_id = 46 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.abenoharukas-300.jp/about/' WHERE spot_id = 47 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.abenoharukas-300.jp/observatory/guide.html' WHERE spot_id = 47 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E3%83%A6%E3%83%8B%E3%83%90%E3%83%BC%E3%82%B5%E3%83%AB%E3%83%BB%E3%82%B9%E3%82%BF%E3%82%B8%E3%82%AA%E3%83%BB%E3%82%B8%E3%83%A3%E3%83%91%E3%83%B3' WHERE spot_id = 48 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.usj.co.jp/web/ja/jp/areas/super-nintendo-world' WHERE spot_id = 48 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://awajihanasajiki.jp/about/' WHERE spot_id = 49 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://awajihanasajiki.jp/about/' WHERE spot_id = 49 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://izanagi-jingu.jp/about/' WHERE spot_id = 50 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://izanagi-jingu.jp/about/' WHERE spot_id = 50 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.sumoto.lg.jp/site/tunagarumachi/16885.html' WHERE spot_id = 51 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.sumoto.lg.jp/site/tunagarumachi/16885.html' WHERE spot_id = 51 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.guinnessworldrecords.com/news/2021/4/24-year-old-koala-midori-of-japan-becomes-the-oldest-in-captivity-ever-655764' WHERE spot_id = 52 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.england-hill.com/guide/' WHERE spot_id = 52 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.uzu-shio.com/access' WHERE spot_id = 53 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.uzu-shio.com/ship' WHERE spot_id = 53 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'http://osaka-chuokokaido.com/ja/history' WHERE spot_id = 54 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'http://osaka-chuokokaido.com/ja/history' WHERE spot_id = 54 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://parksgreenery.city.osaka.lg.jp/article/parks-nakanoshima/' WHERE spot_id = 55 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://parksgreenery.city.osaka.lg.jp/article/parks-nakanoshima/' WHERE spot_id = 55 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://nakano-shima-art.jp/collection/public-art/' WHERE spot_id = 56 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://nakano-shima-art.jp/concept/architecture/' WHERE spot_id = 56 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.mizu.gr.jp/kikanshi/no37/04.html' WHERE spot_id = 57 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.hanjotei.jp/about/' WHERE spot_id = 57 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%A4%A9%E7%A5%9E%E6%A9%8B%E7%AD%8B%E5%95%86%E5%BA%97%E8%A1%97' WHERE spot_id = 58 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.tenjin123.com/%E6%BA%80%E6%AD%A9%E7%8A%B6%EF%BD%9E%E3%80%8C%E5%A4%A9%E7%A5%9E%E6%A9%8B%E7%AD%8B%E3%81%B6%E3%82%89%E3%82%8A%E6%AD%A9%E3%81%8D%E3%80%8D%E2%98%85%E5%B9%B4%E5%86%85%E7%B5%82%E4%BA%86%E3%81%AE%E3%81%8A/' WHERE spot_id = 58 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://osaka-info.jp/spot/dotonbori/' WHERE spot_id = 59 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.glico.com/jp/enjoy/contents/glicosign/' WHERE spot_id = 59 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://osaka-info.jp/spot/namba-parks/' WHERE spot_id = 60 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.osaka.lg.jp/toshiseibi/page/0000648338.html' WHERE spot_id = 60 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%80%9A%E5%A4%A9%E9%96%A3' WHERE spot_id = 61 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.billiken.jp/about/' WHERE spot_id = 61 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.tennojizoo.jp/nakigoe/2005/03/report01.html' WHERE spot_id = 62 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.asahi.com/articles/ASS852697S85OXIE02CM.html' WHERE spot_id = 62 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.senyo.co.jp/ferriswheel/gw-tmp/' WHERE spot_id = 63 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.expo70-park.jp/guide/facility/tower-of-sun/' WHERE spot_id = 64 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.expo70-park.jp/guide/history/' WHERE spot_id = 64 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.minpaku.ac.jp/wp-content/uploads/20200423_0310.pdf' WHERE spot_id = 65 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.weblio.jp/content/%E5%9B%BD%E7%AB%8B%E6%B0%91%E6%97%8F%E5%AD%A6%E5%8D%9A%E7%89%A9%E9%A4%A8' WHERE spot_id = 65 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.sakai.lg.jp/foreign-language/english/visitors/topics/world_heritage_site/index.html' WHERE spot_id = 66 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.sakai.lg.jp/kanko/rekishi/dkofun/database/richutenno.html' WHERE spot_id = 66 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.asahi.com/articles/ASM3W53CWM3WPIHB01D.html' WHERE spot_id = 67 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%B0%BC%E5%B4%8E%E5%9F%8E' WHERE spot_id = 67 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.asahi.com/articles/ASVB44FWBVB4PIHB002M.html' WHERE spot_id = 68 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.nikkansports.com/entertainment/column/naniwa/news/1804254.html' WHERE spot_id = 68 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.amaebisu.com/about/' WHERE spot_id = 69 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%B0%BC%E5%B4%8E%E3%81%88%E3%81%B3%E3%81%99%E7%A5%9E%E7%A4%BE' WHERE spot_id = 69 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%98%AA%E6%80%A5%E8%A5%BF%E5%AE%AE%E3%82%AC%E3%83%BC%E3%83%87%E3%83%81%E3%82%BA' WHERE spot_id = 70 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%98%AA%E6%80%A5%E8%A5%BF%E5%AE%AE%E3%82%AC%E3%83%BC%E3%83%87%E3%83%B3%E3%82%BA' WHERE spot_id = 70 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://koshien-rekishikan.hanshin.co.jp/' WHERE spot_id = 71 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://koshien-rekishikan.hanshin.co.jp/faq/' WHERE spot_id = 71 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%8C%97%E5%B1%B1%E7%B7%91%E5%8C%96%E6%A4%8D%E7%89%A9%E5%9C%92' WHERE spot_id = 72 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.japantripmap.com/hyogo/attraction/nishinomiya-kitayama-botanical-garden' WHERE spot_id = 72 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://crd.ndl.go.jp/reference/entry/index.php?id=1000314779&page=ref_view' WHERE spot_id = 73 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.nishi.or.jp/access/koen/shukugawa.html' WHERE spot_id = 73 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%85%B5%E5%BA%AB%E7%9C%8C%E7%AB%8B%E7%94%B2%E5%B1%B1%E6%A3%AE%E6%9E%97%E5%85%AC%E5%9C%92' WHERE spot_id = 74 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%94%B2%E5%B1%B1' WHERE spot_id = 74 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%AD%9A%E3%81%AE%E6%A3%9A' WHERE spot_id = 75 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%8E%89%E5%AD%90%E7%84%BC_(%E6%98%8E%E7%9F%B3%E5%B8%82)' WHERE spot_id = 75 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%AB%98%E7%A0%82%E6%B5%B7%E6%B5%9C%E5%85%AC%E5%9C%92' WHERE spot_id = 76 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://web.pref.hyogo.lg.jp/kk03/dayori2509/pickup4.html' WHERE spot_id = 76 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.himeji.lg.jp/kanko/0000002775.html' WHERE spot_id = 77 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.city.himeji.lg.jp/aqua/' WHERE spot_id = 77 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.matogata.com/' WHERE spot_id = 78 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%9A%84%E5%BD%A2%E6%B5%B7%E6%B0%B4%E6%B5%B4%E5%A0%B4' WHERE spot_id = 78 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%AE%B6%E5%B3%B6' WHERE spot_id = 79 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%AE%B6%E5%B3%B6%E8%AB%B8%E5%B3%B6' WHERE spot_id = 79 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BC%8A%E5%92%8C%E9%83%BD%E6%AF%94%E5%A3%B2%E7%A5%9E%E7%A4%BE' WHERE spot_id = 80 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%B5%A4%E7%A9%82%E5%BE%A1%E5%B4%8E' WHERE spot_id = 80 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.kiyomizudera.or.jp/stage.php' WHERE spot_id = 81 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.kiyomizudera.or.jp/about/' WHERE spot_id = 81 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BC%8F%E8%A6%8B%E7%A8%B2%E8%8D%B7%E5%A4%A7%E7%A4%BE' WHERE spot_id = 82 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://inari.jp/about/' WHERE spot_id = 82 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.shokoku-ji.jp/kinkakuji/about/' WHERE spot_id = 83 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.shokoku-ji.jp/kinkakuji/about/' WHERE spot_id = 83 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.pref.kyoto.jp/koen-annai/ara.html' WHERE spot_id = 84 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B8%A1%E6%9C%88%E6%A9%8B' WHERE spot_id = 84 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.shokoku-ji.jp/ginkakuji/about/' WHERE spot_id = 85 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.shokoku-ji.jp/ginkakuji/about/' WHERE spot_id = 85 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.byodoin.or.jp/learn/history/' WHERE spot_id = 86 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%B9%B3%E7%AD%89%E9%99%A2' WHERE spot_id = 86 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://nijo-jocastle.city.kyoto.lg.jp/introduction/ninomaru/' WHERE spot_id = 87 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://nijo-jocastle.city.kyoto.lg.jp/introduction/ninomaru/' WHERE spot_id = 87 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.viewland.jp/' WHERE spot_id = 88 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.uminokyoto.jp/spot/detail.php?pid=51' WHERE spot_id = 88 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.yasaka-jinja.or.jp/precinct/honden/' WHERE spot_id = 89 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%A5%87%E5%9C%92%E7%A5%AD' WHERE spot_id = 89 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%B9%B3%E5%AE%89%E7%A5%9E%E5%AE%AE' WHERE spot_id = 90 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%B9%B3%E5%AE%89%E7%A5%9E%E5%AE%AE' WHERE spot_id = 90 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%8A%B1%E8%A6%8B%E5%B0%8F%E8%B7%AF%E9%80%9A' WHERE spot_id = 91 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%83%BD%E3%82%92%E3%81%A9%E3%82%8A' WHERE spot_id = 91 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%9D%B1%E5%AF%BA' WHERE spot_id = 92 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%9D%B1%E5%AF%BA' WHERE spot_id = 92 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.sanjusangendo.jp/' WHERE spot_id = 93 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.sanjusangendo.jp/' WHERE spot_id = 93 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'http://www.ryoanji.jp/' WHERE spot_id = 94 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'http://www.ryoanji.jp/' WHERE spot_id = 94 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://kifunejinja.jp/' WHERE spot_id = 95 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://kifunejinja.jp/' WHERE spot_id = 95 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.kyoto-nishiki.or.jp/' WHERE spot_id = 96 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.kyoto-nishiki.or.jp/' WHERE spot_id = 96 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://kitanotenmangu.or.jp/' WHERE spot_id = 97 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%8C%97%E9%87%8E%E5%A4%A9%E6%BA%80%E5%AE%AE' WHERE spot_id = 97 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BC%8A%E6%A0%B9%E3%81%AE%E8%88%9F%E5%B1%8B' WHERE spot_id = 98 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BC%8A%E6%A0%B9%E3%81%AE%E8%88%9F%E5%B1%8B' WHERE spot_id = 98 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.todaiji.or.jp/' WHERE spot_id = 99 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.todaiji.or.jp/annual/syunie/' WHERE spot_id = 99 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%A5%88%E8%89%AF%E3%81%AE%E3%82%B7%E3%82%AB' WHERE spot_id = 100 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://narashikanko.or.jp/spot/nature/wakakusayama/' WHERE spot_id = 100 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B3%95%E9%9A%86%E5%AF%BA' WHERE spot_id = 101 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B3%95%E9%9A%86%E5%AF%BA' WHERE spot_id = 101 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.kasugataisha.or.jp/' WHERE spot_id = 102 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://www.kasugataisha.or.jp/' WHERE spot_id = 102 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%88%88%E7%A6%8F%E5%AF%BA' WHERE spot_id = 103 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%88%88%E7%A6%8F%E5%AF%BA' WHERE spot_id = 103 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://yoshino-kankou.jp/' WHERE spot_id = 104 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://yoshino-kankou.jp/' WHERE spot_id = 104 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/薬師寺' WHERE spot_id = 105 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/薬師寺' WHERE spot_id = 105 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%94%90%E6%8B%9B%E6%8F%90%E5%AF%BA' WHERE spot_id = 106 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%94%90%E6%8B%9B%E6%8F%90%E5%AF%BA' WHERE spot_id = 106 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B0%B8%E6%98%8E_(%E3%82%B8%E3%83%A3%E3%82%A4%E3%82%A2%E3%83%B3%E3%83%88%E3%83%91%E3%83%B3%E3%83%80' WHERE spot_id = 108 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E3%82%A2%E3%83%89%E3%83%99%E3%83%B3%E3%83%81%E3%83%A3%E3%83%BC%E3%83%AF%E3%83%BC%E3%83%AB%E3%83%89' WHERE spot_id = 108 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%99%BD%E8%89%AF%E6%B5%9C' WHERE spot_id = 109 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%99%BD%E8%89%AF%E6%B5%9C' WHERE spot_id = 109 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%82%A3%E6%99%BA%E6%BB%9D' WHERE spot_id = 110 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%82%A3%E6%99%BA%E6%BB%9D' WHERE spot_id = 110 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%86%8A%E9%87%8E%E6%9C%AC%E5%AE%AE%E5%A4%A7%E7%A4%BE' WHERE spot_id = 111 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%86%8A%E9%87%8E%E6%9C%AC%E5%AE%AE%E5%A4%A7%E7%A4%BE' WHERE spot_id = 111 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/青岸渡寺' WHERE spot_id = 112 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%86%8A%E9%87%8E%E9%82%A3%E6%99%BA%E5%A4%A7%E7%A4%BE' WHERE spot_id = 112 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%92%8C%E6%AD%8C%E5%B1%B1%E5%9F%8E' WHERE spot_id = 113 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%92%8C%E6%AD%8C%E5%B1%B1%E5%9F%8E' WHERE spot_id = 113 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%BD%A6%E6%A0%B9%E5%9F%8E' WHERE spot_id = 114 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%BD%A6%E6%A0%B9%E5%9F%8E' WHERE spot_id = 114 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/白鬚神社' WHERE spot_id = 115 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/白鬚神社' WHERE spot_id = 115 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/延暦寺' WHERE spot_id = 116 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/延暦寺' WHERE spot_id = 116 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%85%AB%E5%B9%A1%E5%A0%80' WHERE spot_id = 117 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%85%AB%E5%B9%A1%E5%A0%80' WHERE spot_id = 117 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%BB%92%E5%A3%81%E3%82%B9%E3%82%AF%E3%82%A2' WHERE spot_id = 118 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%BB%92%E5%A3%81%E3%82%B9%E3%82%AF%E3%82%A2' WHERE spot_id = 118 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%9F%B3%E5%B1%B1%E5%AF%BA' WHERE spot_id = 119 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%9F%B3%E5%B1%B1%E5%AF%BA' WHERE spot_id = 119 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BC%8A%E5%8B%A2%E7%A5%9E%E5%AE%AE' WHERE spot_id = 120 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E3%81%8A%E3%81%8B%E3%81%92%E6%A8%AA%E4%B8%81' WHERE spot_id = 121 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E3%81%8A%E3%81%8B%E3%81%92%E6%A8%AA%E4%B8%81' WHERE spot_id = 121 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E3%83%8A%E3%82%AC%E3%82%B7%E3%83%9E%E3%82%B9%E3%83%91%E3%83%BC%E3%83%A9%E3%83%B3%E3%83%89' WHERE spot_id = 122 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E3%83%8A%E3%82%AC%E3%82%B7%E3%83%9E%E3%82%B9%E3%83%91%E3%83%BC%E3%83%A9%E3%83%B3%E3%83%89' WHERE spot_id = 122 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%B3%A5%E7%BE%BD%E6%B0%B4%E6%97%8F%E9%A4%A8' WHERE spot_id = 123 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%B3%A5%E7%BE%BD%E6%B0%B4%E6%97%8F%E9%A4%A8' WHERE spot_id = 123 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%A7%AB%E8%B7%AF%E5%9F%8E' WHERE spot_id = 124 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%A7%AB%E8%B7%AF%E5%9F%8E' WHERE spot_id = 124 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%9F%8E%E5%B4%8E%E6%B8%A9%E6%B3%89' WHERE spot_id = 125 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%9F%8E%E3%81%AE%E5%B4%8E%E3%81%AB%E3%81%A6' WHERE spot_id = 125 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%AB%B9%E7%94%B0%E5%9F%8E' WHERE spot_id = 126 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E7%AB%B9%E7%94%B0%E5%9F%8E' WHERE spot_id = 126 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%AE%9D%E5%A1%9A%E6%AD%8C%E5%8A%87%E5%9B%A3' WHERE spot_id = 127 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%AE%9D%E5%A1%9A%E5%A4%A7%E5%8A%87%E5%A0%B4' WHERE spot_id = 127 AND question_order = 2 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%BE%B0%E9%BC%93%E6%A5%BC' WHERE spot_id = 128 AND question_order = 1 AND source_url IS NULL;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%87%BA%E7%9F%B3%E3%81%9D%E3%81%B0' WHERE spot_id = 128 AND question_order = 2 AND source_url IS NULL;

-- 分割で移設されたクイズへの補完（移設前の記録に基づく）
-- 旧107-Q2（柳の間）は #226 で 107-Q1 へ繰り上げ済み。その出典を適用
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%87%91%E5%89%9B%E5%B3%AF%E5%AF%BA' WHERE spot_id = 107 AND question_order = 1 AND source_url IS NULL;
-- 旧107-Q1（奥之院の聖域）は #226 で 130-Q1 へ移設済み。その出典を適用
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%AB%98%E9%87%8E%E5%B1%B1' WHERE spot_id = 130 AND question_order = 1 AND source_url IS NULL;
-- 旧120-Q2（外宮の主祭神）は #225 で 129-Q1 へ移設済み。その出典を適用
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E4%BC%8A%E5%8B%A2%E7%A5%9E%E5%AE%AE' WHERE spot_id = 129 AND question_order = 1 AND source_url IS NULL;

COMMIT;
