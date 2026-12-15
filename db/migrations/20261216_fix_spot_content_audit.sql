-- ============================================================================
-- マイグレーション: スポット追加内容の全件精査（2026-12-16）に基づく是正
-- 対象: スポットID 40〜128 のクイズ・紹介文のうち、精査で問題が確認されたもの
--   - クイズ本文の事実誤り・旧情報の修正 11件、紹介文の修正 1件
--   - 出典URL（quizzes.source_url）の是正 33件
--     ※ source_url カラム追加（20261216_add_quiz_source_url.sql）の適用が前提
--
-- 【適用手順と注意事項】
-- 1. 適用順序: 必ず ステージング環境 → 本番環境 の順で適用すること。
-- 2. バックアップ: 適用前に必ず mysqldump 等で事前バックアップを取得すること。
-- 3. 文字コード指定: mysql クライアント実行時は必ず
--    --default-character-set=utf8mb4 を明示すること。
-- ============================================================================

SET NAMES utf8mb4;
START TRANSACTION;

-- ---- クイズ本文・紹介文の修正 ----

UPDATE spots SET description = '木と鋼鉄が融合した白鯨や、全長2,479mで国内最長を誇るスチールドラゴン2000など、日本屈指の絶叫マシンが集まる遊園地です。' WHERE id = 122;
UPDATE quizzes SET question_text = '天神橋筋商店街の1丁目から7丁目まで（約2.6km）をすべて歩ききると、かつて交付されていた記念の賞状は何でしょう？', explanation = '天神橋筋商店街を端から端まで歩き、指定店舗などでスタンプを集めると「満歩状（まんぽじょう）」という完歩証明書が授与されていました。なお、満歩状の配布は2018年12月31日をもって終了しています。' WHERE spot_id = 58 AND question_order = 2;
UPDATE quizzes SET question_text = '天王寺動物園で日本で初めて飼育が始まり、長年にわたり国内で唯一飼育・展示されていた、ニュージーランドの国鳥は何でしょう？', explanation = 'キーウィは1970年に大阪万博を記念してニュージーランド政府から寄贈され、天王寺動物園で日本初の飼育が始まりました。その後も国内で唯一キーウィを飼育展示する動物園でした（繁殖にも取り組みましたが成功例はありませんでした）。最後の1羽は2024年8月に死亡しています。' WHERE spot_id = 62 AND question_order = 2;
UPDATE quizzes SET explanation = '天保山大観覧車のイルミネーションは、翌日の天気予報を知らせる演出で知られます。かつては晴れ＝赤、曇り＝緑、雨＝青の色分けでしたが、2015年のLED化以降は太陽・雲・傘の模様をアニメーションで表示しています。' WHERE spot_id = 63 AND question_order = 1;
UPDATE quizzes SET explanation = '尼崎えびす神社の大鳥居は高さ約17m、笠木の長さ約22mあり、尼崎のシンボルの一つとして親しまれています。' WHERE spot_id = 69 AND question_order = 1;
UPDATE quizzes SET choice_4 = '約1,300本', explanation = '夙川公園にはソメイヨシノを中心に約1,300本の桜が植えられており（西宮市公式・桜樹植栽区間約2.8km）、春には多くの花見客で賑わいます。' WHERE spot_id = 73 AND question_order = 2;
UPDATE quizzes SET choice_2 = '手柄山平和公園', explanation = '姫路市立水族館は、手柄山平和公園（2025年4月1日に手柄山中央公園から名称変更）のエリアに位置しています。' WHERE spot_id = 77 AND question_order = 1;
UPDATE quizzes SET explanation = '金堂の中央には本尊である脱活乾漆造の盧舎那仏坐像が安置され、右に薬師如来立像、左に千手観音立像が並んでいます。' WHERE spot_id = 106 AND question_order = 2;
UPDATE quizzes SET question_text = '昭和40年代、ヘドロが堆積し埋め立てが検討されていた八幡堀について『堀は埋めた瞬間から後悔が始まる』と清掃・泥あげ運動を行い、保存へと導いた団体はどこでしょう？' WHERE spot_id = 117 AND question_order = 2;
UPDATE quizzes SET question_text = 'ナガシマスパーランドの名物コースター『スチールドラゴン2000』が2000年の開業時にギネス認定され、2025年末まで保持していた世界記録は何でしょう？', explanation = 'スチールドラゴン2000は全長2,479mで、開業から2025年末までローラーコースターのトラック世界最長記録を保持していました（現在は国内最長）。' WHERE spot_id = 122 AND question_order = 1;
UPDATE quizzes SET explanation = '辰鼓楼は当初太鼓で時を知らせていましたが、1881年に旧藩医の池口忠恕（ちゅうじょ）が大時計を寄贈し、時計台となりました。' WHERE spot_id = 128 AND question_order = 1;
UPDATE quizzes SET explanation = '出石皿そばは信州上田から国替えとなった仙石氏が連れてきたそば職人の技法と出石焼が融合した名物で、小皿に小分けして提供されます。' WHERE spot_id = 128 AND question_order = 2;

-- ---- 出典URL（source_url）の是正 ----
UPDATE quizzes SET source_url = 'https://www.sonbunkinenkan.com/%E5%AD%AB%E6%96%87%E8%A8%98%E5%BF%B5%E9%A4%A8%E3%81%AB%E3%81%A4%E3%81%84%E3%81%A6' WHERE spot_id = 40 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%A5%BF%E5%AE%AE%E7%A5%9E%E7%A4%BE' WHERE spot_id = 41 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E8%A5%BF%E5%AE%AE%E7%A5%9E%E7%A4%BE' WHERE spot_id = 41 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B5%B7%E9%81%8A%E9%A4%A8' WHERE spot_id = 42 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.kaiyukan.com/connect/blog/2013/06/post-194.html' WHERE spot_id = 42 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%80%9A%E5%A4%A9%E9%96%A3' WHERE spot_id = 44 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.billiken.jp/about/' WHERE spot_id = 44 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.city.osaka.lg.jp/kensetsu/page/0000021695.html' WHERE spot_id = 45 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.city.osaka.lg.jp/kensetsu/page/0000021695.html' WHERE spot_id = 45 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%A2%85%E7%94%B0%E3%82%B9%E3%82%AB%E3%82%A4%E3%83%93%E3%83%AB' WHERE spot_id = 46 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E3%83%A6%E3%83%8B%E3%83%90%E3%83%BC%E3%82%B5%E3%83%AB%E3%83%BB%E3%82%B9%E3%82%BF%E3%82%B8%E3%82%AA%E3%83%BB%E3%82%B8%E3%83%A3%E3%83%91%E3%83%B3' WHERE spot_id = 48 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.city.sumoto.lg.jp/site/tunagarumachi/16885.html' WHERE spot_id = 51 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.city.sumoto.lg.jp/site/tunagarumachi/16885.html' WHERE spot_id = 51 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.guinnessworldrecords.com/news/2021/4/24-year-old-koala-midori-of-japan-becomes-the-oldest-in-captivity-ever-655764' WHERE spot_id = 52 AND question_order = 1;
UPDATE quizzes SET source_url = 'http://osaka-chuokokaido.com/ja/history' WHERE spot_id = 54 AND question_order = 1;
UPDATE quizzes SET source_url = 'http://osaka-chuokokaido.com/ja/history' WHERE spot_id = 54 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://parksgreenery.city.osaka.lg.jp/article/parks-nakanoshima/' WHERE spot_id = 55 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://parksgreenery.city.osaka.lg.jp/article/parks-nakanoshima/' WHERE spot_id = 55 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.mizu.gr.jp/kikanshi/no37/04.html' WHERE spot_id = 57 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E5%A4%A9%E7%A5%9E%E6%A9%8B%E7%AD%8B%E5%95%86%E5%BA%97%E8%A1%97' WHERE spot_id = 58 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.tenjin123.com/%E6%BA%80%E6%AD%A9%E7%8A%B6%EF%BD%9E%E3%80%8C%E5%A4%A9%E7%A5%9E%E6%A9%8B%E7%AD%8B%E3%81%B6%E3%82%89%E3%82%8A%E6%AD%A9%E3%81%8D%E3%80%8D%E2%98%85%E5%B9%B4%E5%86%85%E7%B5%82%E4%BA%86%E3%81%AE%E3%81%8A/' WHERE spot_id = 58 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.city.osaka.lg.jp/toshiseibi/page/0000648338.html' WHERE spot_id = 60 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E9%80%9A%E5%A4%A9%E9%96%A3' WHERE spot_id = 61 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.billiken.jp/about/' WHERE spot_id = 61 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.tennojizoo.jp/nakigoe/2005/03/report01.html' WHERE spot_id = 62 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.asahi.com/articles/ASS852697S85OXIE02CM.html' WHERE spot_id = 62 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.senyo.co.jp/ferriswheel/gw-tmp/' WHERE spot_id = 63 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.gov-online.go.jp/hlj/ja/september_2024/september_2024-05.html' WHERE spot_id = 63 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.amaebisu.com/about/' WHERE spot_id = 69 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.nishi.or.jp/access/koen/shukugawa.html' WHERE spot_id = 73 AND question_order = 2;
UPDATE quizzes SET source_url = 'https://www.city.himeji.lg.jp/kanko/0000002775.html' WHERE spot_id = 77 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://www.pref.kyoto.jp/koen-annai/ara.html' WHERE spot_id = 84 AND question_order = 1;
UPDATE quizzes SET source_url = 'https://ja.wikipedia.org/wiki/%E6%B0%B8%E6%98%8E_(%E3%82%B8%E3%83%A3%E3%82%A4%E3%82%A2%E3%83%B3%E3%83%88%E3%83%91%E3%83%B3%E3%83%80' WHERE spot_id = 108 AND question_order = 1;

COMMIT;
