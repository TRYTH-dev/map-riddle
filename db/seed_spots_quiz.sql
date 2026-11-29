SET NAMES utf8mb4;
START TRANSACTION;

-- ==========================================
-- 1. スポット一覧（map.html の id: 01〜13 に完全一致）
-- ==========================================
INSERT INTO spots (id, name, description, category, latitude, longitude, badge_name, badge_image_url)
VALUES
  (1,  '神戸ポートタワー',           '兵庫県神戸市の観光スポット。', 'ベイエリア',   34.6826000, 135.1867000, '神戸ポートタワー バッジ', ''),
  (2,  'メリケンパーク',             '兵庫県神戸市の観光スポット。', 'ベイエリア',   34.6815000, 135.1892000, 'メリケンパーク バッジ', ''),
  (3,  '神戸ハーバーランド umie',    '兵庫県神戸市の観光スポット。', 'ベイエリア',   34.6786000, 135.1846000, '神戸ハーバーランド umie バッジ', ''),
  (4,  '南京町',                     '兵庫県神戸市の観光スポット。', 'グルメ・街並み', 34.6882000, 135.1890000, '南京町 バッジ', ''),
  (5,  '神戸旧居留地',               '兵庫県神戸市の観光スポット。', '歴史・街並み', 34.6872000, 135.1920000, '神戸旧居留地 バッジ', ''),
  (6,  '生田神社',                   '兵庫県神戸市の観光スポット。', '神社仏閣',     34.6949000, 135.1907000, '生田神社 バッジ', ''),
  (7,  '北野異人館街（風見鶏の館）', '兵庫県神戸市の観光スポット。', '歴史・建築',   34.7014000, 135.1895000, '北野異人館街（風見鶏の館） バッジ', ''),
  (8,  '神戸布引ハーブ園',           '兵庫県神戸市の観光スポット。', '庭園・自然',   34.7174000, 135.1912000, '神戸布引ハーブ園 バッジ', ''),
  (9,  '神戸どうぶつ王国',           '兵庫県神戸市の観光スポット。', '動物園',       34.6545000, 135.2223000, '神戸どうぶつ王国 バッジ', ''),
  (10, '摩耶山 掬星台',              '兵庫県神戸市の観光スポット。', '展望・自然',   34.7339000, 135.2067000, '摩耶山 掬星台 バッジ', ''),
  (11, '六甲ガーデンテラス',         '兵庫県神戸市の観光スポット。', '展望・自然',   34.7634000, 135.2464000, '六甲ガーデンテラス バッジ', ''),
  (12, '有馬温泉',                   '兵庫県神戸市の観光スポット。', '温泉',         34.7973000, 135.2478000, '有馬温泉 バッジ', ''),
  (13, '神戸須磨シーワールド',       '兵庫県神戸市の観光スポット。', '水族館',       34.6439000, 135.1282000, '神戸須磨シーワールド バッジ', '')
ON DUPLICATE KEY UPDATE
  name       = VALUES(name),
  category   = VALUES(category),
  latitude   = VALUES(latitude),
  longitude  = VALUES(longitude),
  badge_name = VALUES(badge_name);

-- ==========================================
-- 2. クイズデータ（spot_id = 1〜13 に直結）
-- ==========================================

-- 01: 神戸ポートタワー
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 1,
  '1963年に開業した神戸ポートタワーの独特な形状は、日本の伝統的なある楽器をイメージして設計されました。その楽器とは何でしょう？',
  '琴（こと）', '鼓（つづみ）', '三味線（しゃみせん）', '琵琶（びわ）', 2,
  '日本の伝統楽器である鼓（つづみ）を長くしたような美しい双曲面構造をしています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 1 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 1,
  '世界で初めてパイプ構造（双曲面構造）を採用した観光タワーである神戸ポートタワーの高さは何メートルでしょう？',
  '108m', '150m', '222m', '333m', 1,
  '煩悩の数と同じ108mの高さです。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 1 AND question_order = 2);

-- 02: メリケンパーク
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 2,
  'メリケンパークの「メリケン」とは、開港当時にこの近くに置かれていたある国の領事館（メリケン波止場）に由来します。どこの国でしょう？',
  'イギリス', 'フランス', 'アメリカ', 'オランダ', 3,
  '「アメリカン」が訛って「メリケン」と呼ばれるようになりました。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 2 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 2,
  'メリケンパークにある、白く巨大なアルファベットで「BE KOBE」と書かれたモニュメントが設置されたのは、どんな節目を記念してのことでしょう？',
  '神戸市制100周年', '神戸開港150年', '阪神・淡路大震災から20年', '明石海峡大橋の開通20周年', 2,
  '2017年（平成29年）の神戸開港150年を記念して設置されました。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 2 AND question_order = 2);

-- 03: 神戸ハーバーランド umie
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 3,
  '神戸ハーバーランドにある商業施設「umie（ウミエ）」の海側に面したエリアで、煉瓦倉庫や大観覧車があるゾーンの名前は何でしょう？',
  'モザイク', 'カレイド', 'パレット', 'キャンバス', 1,
  '海沿いの開放的なショッピング・グルメエリア「umie MOSAIC」です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 3 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 3,
  '神戸ハーバーランドの一角にある「煉瓦倉庫」は、明治時代には何のために使われていた建物でしょう？',
  'ビール工場', '貨物倉庫', '造船所の事務所', '銀行の金庫', 2,
  '神戸港に荷揚げされた貨物を保管するために1890年代に建てられました。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 3 AND question_order = 2);

-- 04: 南京町
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 4,
  '神戸の南京町は「日本三大中華街」の一つに数えられます。残りの2つは「横浜中華街」と、どこの中華街でしょう？',
  '函館元町中華街', '名古屋栄中華街', '博多天神中華街', '長崎新地中華街', 4,
  '横浜中華街・神戸南京町・長崎新地中華街が日本三大中華街です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 4 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 4,
  '南京町の中心にある「あづまや」の周辺には、12体の石像が並んでいます。これらは何をモチーフにしているでしょう？',
  '七福神と五穀豊穣の神', '十二支（干支）', '三国志の武将', '歴代の皇帝', 2,
  '十二支の石像に加え、なぜかパンダの像も1体並んでいます。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 4 AND question_order = 2);

-- 05: 神戸旧居留地
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 5,
  '1868年の神戸開港に伴い設けられた外国人居留地。現在も重厚な近代建築が立ち並びますが、かつて居留地を設計したイギリス人技師の名前は何でしょう？',
  'トーマス・グラバー', 'ジョサイア・コンドル', 'ジョン・ウィリアム・ハート', 'ウィリアム・メレル・ヴォーリズ', 3,
  'J.W.ハートによって下水道や街路樹を備えた近代的な街並みが設計されました。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 5 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 5,
  '神戸旧居留地にある「旧居留地十五番館」は、明治時代の居留地時代の建物として唯一現存するもので、国の何に指定されているでしょう？',
  '重要文化財', '国宝', '特別史跡', '登録有形文化財', 1,
  '旧アメリカ領事館としても使われた建物で、国の重要文化財に指定されています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 5 AND question_order = 2);

-- 06: 生田神社
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 6,
  '生田神社の境内にある「生田の森」は、歴史上有名なある合戦の舞台となりました。源氏と平氏が戦った何の戦いでしょう？',
  '壇ノ浦の戦い', '屋島の戦い', '宇治川の戦い', '一ノ谷の戦い', 4,
  '源平合戦「一ノ谷の戦い」で平氏軍が陣を敷いた場所として知られます。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 6 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 6,
  '「神戸（こうべ）」という地名の由来は、生田神社を守る人々（または神社の経済を支える民戸）を指すある言葉が変化したものとされています。その言葉とは何でしょう？',
  'かんべ', 'しんべ', 'じんべ', 'こうど', 1,
  '生田神社の「神封戸（かんべ）」が転じて「こうべ」になったといわれています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 6 AND question_order = 2);

-- 07: 北野異人館街（風見鶏の館）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 7,
  '「風見鶏の館」を建てたドイツ人貿易商の名前は何でしょう？（館の正式名称にもなっています）',
  'シュリーマン', 'トーマス', 'ライン', 'ゲーテ', 2,
  'ゴットフリート・トーマス氏の自邸として建てられ、正式名称は「旧トーマス住宅」です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 7 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 7,
  '風見鶏の館の屋根の上にある風見鶏には、風向きを知る以外にどのような意味（役割）が込められているでしょう？',
  '商売繁盛', '子孫繁栄', '魔除け', '航海の安全', 3,
  '雄鶏は警戒心が強く、悪いものを追い払う魔除けの意味が込められています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 7 AND question_order = 2);

-- 08: 神戸布引ハーブ園
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 8,
  '神戸布引ハーブ園へアクセスするために乗る乗り物は何でしょう？',
  'ケーブルカー', 'ロープウェイ', 'モノレール', '観光リフト', 2,
  '新神戸駅近くから「神戸布引ロープウェイ」に乗って約10分で山頂へ到着します。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 8 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 8,
  'ハーブ園の周辺には「日本三大神滝」の一つに数えられる名瀑があります。その滝の名前は何でしょう？',
  '華厳の滝', '那智の滝', '袋田の滝', '布引の滝', 4,
  '雄滝・雌滝・夫婦滝・鼓ヶ滝の4つの滝の総称で、日本三大神滝の一つです。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 8 AND question_order = 2);

-- 09: 神戸どうぶつ王国
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 9,
  '神戸どうぶつ王国はポートアイランドにありますが、2014年に現在の名称にリニューアルする前は何という名前の施設だったでしょう？',
  '神戸花鳥園', '神戸サファリパーク', 'ポートアイランド動物園', '神戸熱帯植物園', 1,
  '2006年に「神戸花鳥園」として開園し、2014年に「神戸どうぶつ王国」へ生まれ変わりました。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 9 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 9,
  '神戸どうぶつ王国で飼育されている、「動かない鳥」として有名な大型の鳥は何でしょう？',
  'フラミンゴ', 'ペリカン', 'ハシビロコウ', 'エミュー', 3,
  '鋭い目つきとほとんど動かない姿で人気の大型鳥類です。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 9 AND question_order = 2);

-- 10: 摩耶山 掬星台
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 10,
  '摩耶山・掬星台からの夜景は「日本三大夜景」の一つに数えられます。あとの2つは函館山（北海道）と、どこの山でしょう？',
  '藻岩山（北海道）', '若草山（奈良県）', '皿倉山（福岡県）', '稲佐山（長崎県）', 4,
  '函館山・摩耶山・稲佐山の夜景が日本三大夜景とされています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 10 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 10,
  '展望広場「掬星台（きくせいだい）」という名前の由来は、「手を伸ばせば〇〇を掬（すく）えそう」なほど美しい景色から来ています。〇〇に入る言葉は何でしょう？',
  '海', '雲', '星', '夢', 3,
  '「手で星を掬（すく）える」ほどの絶景であることが名前の由来です。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 10 AND question_order = 2);

-- 11: 六甲ガーデンテラス（旧：六甲山からID=11に変更）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 11,
  '1903年（明治36年）、六甲山に日本で初めて作られたスポーツ施設は何でしょう？',
  'スキー場', 'テニスコート', 'ゴルフ場', 'スケートリンク', 3,
  'イギリス人貿易商アーサー・グルームらによって日本初のゴルフ場「神戸ゴルフ倶楽部」が開設されました。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 11 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 11,
  '六甲ガーデンテラス内にある展望台「自然体感展望台 六甲枝垂れ（しだれ）」は、山の頂上に立つ何に見立てて設計されたでしょう？',
  '一本の大樹', '巨大な鳥の巣', '咲いたばかりの桜', '雲の塊', 1,
  'ヒノキのフレームで覆われたドームが「山の上に立つ一本の大樹」を表現しています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 11 AND question_order = 2);

-- 12: 有馬温泉（ID=12に変更）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 12,
  '有馬温泉は「日本三古湯」の一つです。残りの2つは道後温泉（愛媛県）と、どこの温泉でしょう？',
  '草津温泉（群馬県）', '下呂温泉（岐阜県）', '白浜温泉（和歌山県）', '別府温泉（大分県）', 3,
  '日本書紀にも登場する有馬温泉・道後温泉・白浜温泉が日本三古湯です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 12 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 12,
  '有馬温泉の名物のお湯には、鉄分と塩分を含み茶褐色に濁った「金泉」と、無色透明な「何泉」の2種類があるでしょう？',
  '銀泉', '銅泉', '白泉', '玉泉', 1,
  '茶褐色の「金泉」に対し、炭酸泉やラジウム泉の無色透明なお湯は「銀泉」と呼ばれます。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 12 AND question_order = 2);

-- 13: 神戸須磨シーワールド（新規追加）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 13,
  '2024年6月に開業した「神戸須磨シーワールド」で、西日本で唯一パフォーマンスを見ることができる海の生き物は何でしょう？',
  'シャチ', 'ジンベエザメ', 'ジュゴン', 'イッカク', 1,
  'オルカスタジアムで西日本唯一のシャチのパフォーマンスを楽しめます。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 13 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 13,
  '神戸須磨シーワールドの前身として、1987年から2023年まで長年親しまれた水族館の愛称は何でしょう？',
  'スマスイ', 'コベスイ', 'ハマスイ', 'ウミスイ', 1,
  '神戸市立須磨海浜水族園は「スマスイ」の愛称で親しまれていました。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 13 AND question_order = 2);

COMMIT;