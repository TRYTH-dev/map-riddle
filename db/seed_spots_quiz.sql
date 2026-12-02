SET NAMES utf8mb4;
START TRANSACTION;

-- ==========================================
-- 1. スポット一覧（kobeSpots の id: 01〜39 に完全一致）
-- ==========================================
INSERT INTO spots (id, name, description, category, latitude, longitude, badge_name, badge_image_url)
VALUES
  (1,  '神戸ポートタワー',                 '兵庫県神戸市の観光スポット。', 'ベイエリア',     34.6826000, 135.1867000, '神戸ポートタワー バッジ', ''),
  (2,  'メリケンパーク',                   '兵庫県神戸市の観光スポット。', 'ベイエリア',     34.6820137, 135.1884238, 'メリケンパーク バッジ', ''),
  (3,  '神戸ハーバーランド umie',          '兵庫県神戸市の観光スポット。', 'ベイエリア',     34.6795000, 135.1825000, '神戸ハーバーランド umie バッジ', ''),
  (4,  '南京町',                           '兵庫県神戸市の観光スポット。', 'グルメ・街並み', 34.6882000, 135.1890000, '南京町 バッジ', ''),
  (5,  '神戸旧居留地',                     '兵庫県神戸市の観光スポット。', '歴史・街並み',   34.6872000, 135.1920000, '神戸旧居留地 バッジ', ''),
  (6,  '生田神社',                         '兵庫県神戸市の観光スポット。', '神社仏閣',       34.6949000, 135.1907000, '生田神社 バッジ', ''),
  (7,  '風見鶏の館',                       '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7014000, 135.1895000, '風見鶏の館 バッジ', ''),
  (8,  '神戸布引ハーブ園',                 '兵庫県神戸市の観光スポット。', '庭園・自然',     34.7174000, 135.1912000, '神戸布引ハーブ園 バッジ', ''),
  (9,  '神戸どうぶつ王国',                 '兵庫県神戸市の観光スポット。', '動物園',         34.6545000, 135.2223000, '神戸どうぶつ王国 バッジ', ''),
  (10, '摩耶山 掬星台',                    '兵庫県神戸市の観光スポット。', '展望・自然',     34.7339000, 135.2067000, '摩耶山 掬星台 バッジ', ''),
  (11, '六甲ガーデンテラス',               '兵庫県神戸市の観光スポット。', '展望・自然',     34.7634000, 135.2464000, '六甲ガーデンテラス バッジ', ''),
  (12, '有馬温泉',                         '兵庫県神戸市の観光スポット。', '温泉',           34.7973000, 135.2478000, '有馬温泉 バッジ', ''),
  (13, '神戸須磨シーワールド',             '兵庫県神戸市の観光スポット。', '水族館',         34.6439000, 135.1282000, '神戸須磨シーワールド バッジ', ''),
  (14, '王子動物園',                       '兵庫県神戸市の観光スポット。', '動物園',         34.7100000, 135.2144400, '王子動物園 バッジ', ''),
  (15, '灘浜サイエンススクエア',           '兵庫県神戸市の観光スポット。', '科学館・学習',   34.7019830, 135.2365420, '灘浜サイエンススクエア バッジ', ''),
  (16, '神戸海洋博物館',                   '兵庫県神戸市の観光スポット。', '博物館・展示',   34.6827800, 135.1883300, '神戸海洋博物館 バッジ', ''),
  (17, '萌黄の館',                        '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7009080, 135.1892280, '萌黄の館 バッジ', ''),
  (18, 'ラインの館',                      '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7011110, 135.1911830, 'ラインの館 バッジ', ''),
  (19, 'うろこの家・展望ギャラリー',       '兵庫県神戸市の観光スポット。', '歴史・建築', 34.7029440, 135.1906350, 'うろこの家・展望ギャラリー バッジ', ''),
  (20, '英国館',                         '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7007270, 135.1911640, '英国館バッジ', ''),
  (21, 'ベンの家',                       '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7009350, 135.1915320, 'ベンの家 バッジ', ''),
  (22, '洋館長屋（仏蘭西館）',            '兵庫県神戸市の観光スポット。', '歴史・建築',   34.7008500, 135.1913860, '洋館長屋（仏蘭西館） バッジ', ''),
  (23, '山手八番館',                     '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7030300, 135.1910230, '山手八番館バッジ', ''),
  (24, '北野外国人倶楽部',                '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7030780, 135.1913510, '北野外国人倶楽部バッジ', ''),
  (25, '坂の上の異人館',                  '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7030780, 135.1913510, '坂の上の異人館 バッジ', ''),
  (26, '神戸トリックアート 不思議な領事館', '兵庫県神戸市の観光スポット。', 'ミュージアム', 34.7008820, 135.1908620, '神戸トリックアート 不思議な領事館 バッジ', ''),
  (27, '神戸北野美術館',                  '兵庫県神戸市の観光スポット。', '美術館',         34.7012790, 135.1914610, '神戸北野美術館 バッジ', ''),
  (28, '香りの家オランダ館',               '兵庫県神戸市の観光スポット。', '歴史・建築',   34.7021430, 135.1905900, '香りの家オランダ館バッジ', ''),
  (29, 'デンマーク館',                    '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7022980, 135.1904890, 'デンマーク館 バッジ', ''),
  (30, 'ウィーン・オーストリアの家',        '兵庫県神戸市の観光スポット。', '歴史・建築',     34.7023900, 135.1907610, 'ウィーン・オーストリアの家 バッジ', ''),
  (31, 'KOTO no HAKO KOBE',                '兵庫県神戸市の観光スポット。', 'ショッピング',   34.7043760, 135.1951690, 'KOTO no HAKO KOBE バッジ', ''),
  (32, 'アトア（átoa）',                   '兵庫県神戸市の観光スポット。', '水族館',         34.6831740, 135.1936280, 'アトア（átoa） バッジ', ''),
  (33, '市章山',                           '兵庫県神戸市の観光スポット。', '展望・自然',     34.7032780, 135.1803890, '市章山 バッジ', ''),
  (34, '錨山',                             '兵庫県神戸市の観光スポット。', '展望・自然',     34.7018260, 135.1797220, '錨山 バッジ', ''),
  (35, '堂徳山',                           '兵庫県神戸市の観光スポット。', '展望・自然',     34.7061980, 135.1828690, '堂徳山 バッジ', ''),
  (36, 'バンドー神戸青少年科学館',         '兵庫県神戸市の観光スポット。', '科学館・学習',   34.6661110, 135.2186110, 'バンドー神戸青少年科学館 バッジ', ''),
  (37, 'ハーバーランドmozaiku',            '兵庫県神戸市の観光スポット。', 'ベイエリア',     34.6785450, 135.1850160, 'ハーバーランドmozaiku バッジ', ''),
  (38, 'ハーバーセンター',                 '兵庫県神戸市の観光スポット。', 'ショッピング',   34.6783300, 135.1802800, 'ハーバーセンター バッジ', ''),
  (39, 'プロメナ神戸',                     '兵庫県神戸市の観光スポット。', 'ショッピング',   34.6797850, 135.1810070, 'プロメナ神戸 バッジ', '')
ON DUPLICATE KEY UPDATE
  name       = VALUES(name),
  category   = VALUES(category),
  latitude   = VALUES(latitude),
  longitude  = VALUES(longitude),
  badge_name = VALUES(badge_name);

-- ==========================================
-- 2. クイズデータ（spot_id = 1〜39 に直結）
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

-- 11: 六甲ガーデンテラス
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

-- 12: 有馬温泉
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

-- 13: 神戸須磨シーワールド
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

-- 14: 王子動物園
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 14,
  '神戸市立王子動物園は、日本で唯一ある2種類の人気動物を同時に見ることができる動物園として知られていました。ジャイアントパンダと何でしょう？',
  'ラッコ', 'コアラ', 'オカピ', 'ホッキョクグマ', 2,
  'ジャイアントパンダとコアラの両方を飼育していた日本唯一の動物園です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 14 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 14,
  '王子動物園の敷地内に保存されている、国の重要文化財に指定された異人館の名前は何でしょう？',
  '旧ハッサム住宅', '旧トーマス住宅', '旧ハンター住宅', '旧シャープ住宅', 3,
  '神戸最大級の異人館である「旧ハンター住宅」が園内に移築保存されています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 14 AND question_order = 2);

-- 15: 灘浜サイエンススクエア
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 15,
  '灘浜サイエンススクエアは、神戸に本社を置く大手鉄鋼メーカーの企業博物館です。その企業とはどこでしょう？',
  '川崎重工業', '住友ゴム工業', 'アシックス', '神戸製鋼所', 4,
  '神戸製鋼所（KOBELCO）が運営する体験型学習施設で、製鉄や発電の仕組みを学べます。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 15 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 15,
  '灘浜サイエンススクエアの展示テーマとなっている4つの分野は「製鉄」「発電」「エネルギー」ともう一つは何でしょう？',
  '宇宙', '環境', 'ロボット', '海洋', 2,
  '「製鉄・発電・エネルギー・環境」をテーマに遊びながら科学を学べます。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 15 AND question_order = 2);

-- 16: 神戸海洋博物館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 16,
  '神戸海洋博物館のシンボルである白いスペースフレームの大屋根は、海を走る何の姿をモチーフにしているでしょう？',
  '帆船の帆と波', 'クジラの尾びれ', 'カモメの翼', '灯台の光', 1,
  '大海原を駆ける帆船の帆と白波をイメージした美しい建築です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 16 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 16,
  '神戸海洋博物館の館内に併設されている、バイクや新幹線などの実物を展示する企業ミュージアムはどこでしょう？',
  '三菱みなとみらい技術館', 'バンドー科学館', 'カワサキワールド', 'UCCコーヒー博物館', 3,
  '川崎重工グループの企業ミュージアム「カワサキワールド」が併設されています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 16 AND question_order = 2);

-- 17: 萌黄の館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 17,
  '「萌黄の館」は明治時代に建てられた異人館ですが、かつてはどこの国の総領事邸として使われていたでしょう？',
  'イギリス', 'アメリカ', 'ドイツ', 'フランス', 2,
  '1903年にアメリカ総領事ハンター・シャープ氏の邸宅として建築されました。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 17 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 17,
  '「萌黄の館」という名前の由来にもなっている、外壁の特徴的な色は何色でしょう？',
  '鮮やかな黄色', '淡いピンク色', 'レンガ色', '淡い緑色（萌黄色）', 4,
  '修復工事の際に建築当時の淡いグリーン（萌黄色）の外壁が復元されたことから名付けられました。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 17 AND question_order = 2);

-- 18: ラインの館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 18,
  '大正時代に建てられた異人館「ラインの館」の名前は、ドイツを流れるある有名な川に由来しています。その川とは何でしょう？',
  'ドナウ川', 'エルベ川', 'ライン川', 'モーゼル川', 3,
  'ドイツの有名な「ライン川」にちなんで一般公募で名付けられました。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 18 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 18,
  'ラインの館は北野異人館街の中でも数少ない、ある特徴を持つ公開異人館です。その特徴とは何でしょう？',
  '入館料が無料', '24時間営業', '宿泊ができる', 'ペット同伴で入館できる', 1,
  '神戸市が所有・管理しており、無料で自由に見学できる貴重な異人館です。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 18 AND question_order = 2);

-- 19: うろこの家・展望ギャラリー
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 19,
  '「うろこの家」という名前の由来は、外壁に貼られた天然石（スレート）が何に似ていることから来ているでしょう？',
  '松ぼっくり', '魚のうろこ', '亀の甲羅', '鳥の羽', 2,
  '約3,000枚の天然スレートが魚のうろこのように見えることから名付けられました。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 19 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 19,
  'うろこの家の庭にある、鼻をなでると幸運が訪れると言われている動物のブロンズ像は何でしょう？',
  'ライオン', 'ウサギ', 'フクロウ', 'イノシシ（カリドン）', 4,
  'イタリア・フィレンツェにある像の複製で、鼻をなでると願いが叶うパワースポットとして人気です。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 19 AND question_order = 2);

-- 20: 英国館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 20,
  '北野の「英国館」の2階に再現されている、イギリスの有名な架空の探偵の部屋は誰の部屋でしょう？',
  'エルキュール・ポアロ', 'ミス・マープル', 'シャーロック・ホームズ', 'ジェームズ・ボンド', 3,
  'ベーカー街221Bにあるシャーロック・ホームズの部屋が忠実に再現されています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 20 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 20,
  '英国館の1階には、かつて実際に使われていたイギリスの伝統的なある飲食店が再現されています。何でしょう？',
  'イングリッシュ・パブ', 'フィッシュ＆チップス屋', 'アフタヌーンティー専門店', 'ベーカリー', 1,
  '重厚なカウンターを備えた本格イングリッシュ・パブ「キング・オブ・キングス」があります。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 20 AND question_order = 2);

-- 21: ベンの家
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 21,
  '「ベンの家」に住んでいたイギリス人狩猟家ベン・アリソン氏の趣味に関連し、館内に多数展示されているものは何でしょう？',
  '古代の土器', '動物の剥製', '鉄道模型', '航海図', 2,
  '冒険家・狩猟家だったベン氏が世界中から集めた珍しい動物の剥製が展示されています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 21 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 21,
  'ベンの家のシンボルとして入り口付近で出迎えてくれる、巨大な白い動物の剥製は何でしょう？',
  'シロサイ', '白オオカミ', 'ユキヒョウ', 'ホッキョクグマ', 4,
  '高さ約3メートルもある巨大なホッキョクグマの剥製がシンボルです。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 21 AND question_order = 2);

-- 22: 洋館長屋（仏蘭西館）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 22,
  '「洋館長屋（仏蘭西館）」が「長屋」と呼ばれる理由は、建物がどのような構造になっているからでしょう？',
  '10軒の部屋が一直線に並んでいる', '全長が100メートルある', '左右対称の2軒長屋になっている', '木造平屋建てである', 3,
  '中央の壁を境に左右対称に造られた2世帯住宅（2軒長屋）の構造をしています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 22 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 22,
  '洋館長屋（仏蘭西館）では、かつてどのような人々が住むための賃貸住宅として建てられたでしょう？',
  '外国人向けの高級アパート', '日本人外交官の宿舎', '留学生の寮', '船員の宿泊所', 1,
  '明治時代、神戸に滞在する外国人向けの高級賃貸住宅として建てられました。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 22 AND question_order = 2);

-- 23: 山手八番館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 23,
  '山手八番館にある「座ると願いが叶う」として大人気の椅子の名前は何でしょう？',
  'ジュピターの椅子', 'サターンの椅子', 'ヴィーナスの椅子', 'マーキュリーの椅子', 2,
  'ローマ神話の農耕神サターン（サトゥルヌス）にちなんだ「サターンの椅子」です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 23 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 23,
  '山手八番館に展示されている「サターンの椅子」は2脚ありますが、どのように座るのが正しいとされているでしょう？',
  '2人同時に手を繋いで座る', '目を閉じて後ろ向きに座る', '靴を脱いで正座して座る', '向かって右が女性用、左が男性用', 4,
  '向かって右側が女性用、左側が男性用とされています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 23 AND question_order = 2);

-- 24: 北野外国人倶楽部
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 24,
  '北野外国人倶楽部は、明治・大正時代に神戸に滞在していた外国人たちが集うどのような場所をイメージして再現されているでしょう？',
  '貿易取引所', '教会', '社交場（会員制クラブ）', '図書館', 3,
  '当時の外国人たちの華やかな社交場（クラブハウス）の雰囲気を再現しています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 24 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 24,
  '北野外国人倶楽部の館内で体験できる人気のサービスは何でしょう？',
  '中世ヨーロッパ風のドレスを着て記念撮影', '本格的な乗馬体験', '香水の手作り体験', 'ワインの醸造体験', 1,
  '豪華なドレスを着て貴婦人気分で記念撮影ができるサービスが人気です。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 24 AND question_order = 2);

-- 25: 坂の上の異人館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 25,
  '「坂の上の異人館」は、北野異人館街の中で唯一ある国の家具や美術品を展示している異人館です。どこの国でしょう？',
  'インド', '中国', 'トルコ', 'ロシア', 2,
  'かつて中国領事館としても使われ、中国の歴史的家具や美術品が展示されています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 25 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 25,
  '坂の上の異人館の庭に置かれている、ある動物の石像の間を通り抜けると幸福になれると言われています。その動物は何でしょう？',
  '龍', 'パンダ', '鶴', '唐獅子（狛犬）', 4,
  '一対の唐獅子（狛犬）の間を通り抜けると良縁や幸福が訪れるとされています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 25 AND question_order = 2);

-- 26: 神戸トリックアート 不思議な領事館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 26,
  '「神戸トリックアート 不思議な領事館」の建物は、かつて実際にどこの国の領事館として使われていたでしょう？',
  'ブラジル', 'スペイン', 'パナマ', 'スイス', 3,
  '戦前まで実際に「旧パナマ領事館」として使用されていた歴史ある建物です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 26 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 26,
  'トリックアート館の楽しみ方として最も推奨されていることは何でしょう？',
  '作品に触れたりポーズをとって写真を撮影する', '静かに遠くから鑑賞する', '懐中電灯で照らしながら歩く', '3Dメガネをかけて見る', 1,
  '目の錯覚を利用した絵の前でポーズをとり、カメラで撮影することで完成する体験型アートです。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 26 AND question_order = 2);

-- 27: 神戸北野美術館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 27,
  '神戸北野美術館の建物は、1898年（明治31年）に建てられた当初、何の施設として使われていたでしょう？',
  'フランス人学校の校舎', 'アメリカ領事館官舎', '銀行の支店', '教会', 2,
  '旧アメリカ領事館官舎として建てられた歴史的建造物を美術館として活用しています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 27 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 27,
  '神戸北野美術館の館内にあるカフェスペースやギャラリーの大きな特徴は何でしょう？',
  '地下に巨大な迷路がある', 'プラネタリウムが併設されている', '温泉の足湯がある', '異人館の庭を眺めながらアートとカフェを楽しめる', 4,
  '異人館ならではの落ち着いた庭園と歴史建築の中でアート鑑賞とカフェを楽しめます。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 27 AND question_order = 2);

-- 28: 香りの家オランダ館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 28,
  '「香りの家オランダ館」で体験できる、世界に一つだけのオリジナルアイテムを作る人気メニューは何でしょう？',
  'アロマキャンドルづくり', 'ハーブティーのブレンド', 'オリジナル香水づくり', '石鹸の彫刻', 3,
  '年齢や星座、好きな香りなどのデータから調合するオリジナル香水づくりが大人気です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 28 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 28,
  'オランダ館の庭には、オランダの象徴ともいえるある建造物のミニチュアが設置されています。何でしょう？',
  '風車', '運河の跳ね橋', '木靴のオブジェ', 'チューリップの塔', 1,
  'オランダの風景を象徴する可愛らしい風車が庭園に建っています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 28 AND question_order = 2);

-- 29: デンマーク館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 29,
  '北野の「デンマーク館」で大きく紹介されている、デンマークを代表する有名な童話作家は誰でしょう？',
  'グリム兄弟', 'アンデルセン', 'ペロー', 'イソップ', 2,
  '「人魚姫」や「みにくいアヒルの子」の作者ハンス・クリスチャン・アンデルセンの資料が展示されています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 29 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 29,
  'デンマーク館の館内には、かつて北欧の海で活躍したある船の模型や歴史資料が展示されています。何の船でしょう？',
  '黒船', 'タイタニック号', 'サンタマリア号', 'バイキング船', 4,
  '北欧の海洋民族バイキングの歴史やバイキング船に関する展示が見どころの一つです。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 29 AND question_order = 2);

-- 30: ウィーン・オーストリアの家
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 30,
  '「ウィーン・オーストリアの家」で生涯や功績が詳しく紹介されている、オーストリア出身の有名な作曲家は誰でしょう？',
  'ベートーヴェン', 'バッハ', 'モーツァルト', 'ショパン', 3,
  'ザルツブルク生まれの天才作曲家モーツァルトの直筆楽譜の複製や愛用のフォルテピアノの複製などが展示されています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 30 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 30,
  'ウィーン・オーストリアの家では、18世紀のオーストリアの宮廷文化を象徴するある人物の肖像画なども飾られています。ハプスブルク家の有名な女帝といえば誰でしょう？',
  'マリア・テレジア', 'エリザベス1世', 'エカチェリーナ2世', 'クレオパトラ', 1,
  'ハプスブルク家の女帝マリア・テレジアや王妃マリー・アントワネットゆかりの展示があります。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 30 AND question_order = 2);

-- 31: KOTO no HAKO KOBE
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 31,
  '「KOTO no HAKO KOBE（コトノハコ神戸）」は、どの駅のすぐ目の前に直結している商業施設でしょう？',
  '三ノ宮駅', '新神戸駅', '元町駅', '神戸駅', 2,
  '山陽新幹線・地下鉄「新神戸駅」に直結した商業施設（旧・新神戸オリエンタルアベニュー）です。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 31 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 31,
  'KOTO no HAKO KOBEの館内には、神戸布引ハーブ園へ向かうある乗り物の乗り場が直結しています。何でしょう？',
  'ケーブルカー', '遊覧船', 'トロッコ列車', 'ロープウェイ', 4,
  '「神戸布引ロープウェイ」の山麓駅（ハーブ園山麓駅）へスムーズにアクセスできます。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 31 AND question_order = 2);

-- 32: アトア（átoa）
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 32,
  '新港突堤西地区にある「アトア（átoa）」は、水族館と何の要素を融合させた新しいスタイルの施設でしょう？',
  '遊園地', '温泉', 'アート（デジタルアート・舞台美術）', '図書館', 3,
  '「アクアリウム（水族館）」と「アート」が融合した劇場型アクアリウムです。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 32 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 32,
  'アトアの館内で特に人気の高い、日本最大級の大きさを誇るある形の槽は何でしょう？',
  '球体水槽', 'ピラミッド型水槽', 'ドーナツ型水槽', '螺旋階段型水槽', 1,
  '光や音の演出と連動する日本最大級の球体水槽「AQUA TERRA」がシンボルです。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 32 AND question_order = 2);

-- 33: 市章山
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 33,
  '市章山の山腹に電飾で描かれている神戸市の市章は、あるカタカナ2文字を組み合わせてデザインされています。その2文字は何でしょう？',
  'コ と ベ', 'カ と ウ', 'ミ と ナ', 'ヒ と ヨ', 2,
  '神戸の旧仮名遣い「カウベ」の「カ」と「ウ」を図案化したもので、扇の形にも見えます。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 33 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 33,
  '市章山の電飾は普段は緑色（または白色）に点灯していますが、特別な日や記念日には何色にライトアップされることがあるでしょう？',
  '真っ黒に消灯する', '点滅してモールス信号を送る', 'レーザービームを発射する', 'ブルーやピンクなどカラフルな色', 4,
  '啓発キャンペーンや記念日に合わせてブルーやピンクなどにカラーライトアップされます。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 33 AND question_order = 2);

-- 34: 錨山
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 34,
  '市章山のすぐ西隣にある「錨山（いかりやま）」の山腹に電飾で描かれているマークは何でしょう？',
  '舵輪（だりん）', '灯台', '船の錨（いかり）', 'カモメ', 3,
  '港町・神戸を象徴する「錨（いかり）」のマークが夜空に浮かび上がります。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 34 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 34,
  '錨山の電飾（もともとは松の植樹）が最初に作られたのは、1903年（明治36年）に行われたあるイベントを記念してのことでした。何でしょう？',
  '観艦式（かんかんしき）', 'オリンピック', '万国博覧会', '鉄道の開通式', 1,
  '明治天皇が臨席された観艦式を記念して山肌に松を植えて錨の形を作ったのが始まりです。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 34 AND question_order = 2);

-- 35: 堂徳山
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 35,
  '市章山・錨山の近くにある「堂徳山（どうとくやま）」には、ビーナスブリッジとともに有名な展望スポットがあります。螺旋状のループ橋の名前は何でしょう？',
  'エンジェルブリッジ', 'ビーナスブリッジ', 'マーメイドブリッジ', 'スターライトブリッジ', 2,
  '8の字型の螺旋橋「ビーナスブリッジ」があり、カップルに人気の夜景スポットです。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 35 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 35,
  '堂徳山の展望台（ビーナスブリッジ）にある「愛の鍵モニュメント」には、カップルたちが何をロックして永遠の愛を誓うでしょう？',
  '自転車のチェーン', '手錠', '指輪', '南京錠', 4,
  'メッセージを刻んだ南京錠を取り付ける「愛の鍵モニュメント」として親しまれています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 35 AND question_order = 2);

-- 36: バンドー神戸青少年科学館
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 36,
  'ポートアイランドにある「バンドー神戸青少年科学館」には、神戸市内唯一のある大型映像施設が備わっています。何でしょう？',
  'IMAXシアター', '4DX映画館', 'プラネタリウム', 'ドライブインシアター', 3,
  '直径20メートルのドームスクリーンを備えた神戸市内唯一のプラネタリウムがあります。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 36 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 36,
  'バンドー神戸青少年科学館の展示室で体験できる、月の重力を疑似体験して大ジャンプができる人気の装置は何でしょう？',
  '時空ホッパー', 'タイムマシン', 'スペースラボ', 'ムーンウォーカー', 1,
  '地球の約6分の1である月の重力を疑似体験できる「時空ホッパー」が人気です。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 36 AND question_order = 2);

-- 37: ハーバーランドmozaiku
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 37,
  'ハーバーランドの海沿いにある「モザイク（MOSAIC）」のすぐ隣にそびえ立つ、夜にはイルミネーションが輝くランドマークは何でしょう？',
  'ジェットコースター', '大観覧車', 'バンジージャンプ台', '自由の女神像', 2,
  '約12万個のLEDで彩られる「モザイク大観覧車」が海辺の夜景を演出します。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 37 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 37,
  'モザイク大観覧車のすぐそばにある、子供たちに大人気の国民的キャラクターのミュージアムは何でしょう？',
  'ドラえもん未来デパート', 'ポケモンセンター', 'ジブリパーク', '神戸アンパンマンこどもミュージアム＆モール', 4,
  '「神戸アンパンマンこどもミュージアム＆モール」が隣接しており家族連れに大人気です。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 37 AND question_order = 2);

-- 38: ハーバーセンター
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 38,
  '神戸ハーバーランドにある商業ビル「神戸ハーバーセンター」の地下やJR神戸駅方面をつなぐ地下街の名前は何でしょう？',
  'さんちか', 'メトロこうべ', 'デュオこうべ', 'クリスタ長堀', 3,
  'JR神戸駅とハーバーランドを結ぶ地下街「デュオこうべ（浜の手）」と直結しています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 38 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 38,
  '神戸ハーバーセンターのビル内には、地元の情報発信拠点としてあるメディアのスタジオや本社が入居しています。何でしょう？',
  'ラジオ関西', 'サンテレビ', '神戸新聞社', 'NHK神戸放送局', 1,
  '兵庫県域のAMラジオ局「ラジオ関西」の本社・スタジオが入居しています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 38 AND question_order = 2);

-- 39: プロメナ神戸
INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 39,
  'ハーバーランドの「プロメナ神戸」の上層階（7階〜16階）に入っている、24時間営業の大型温浴施設の名前は何でしょう？',
  '有馬太閤の湯', '神戸ハーバーランド温泉 万葉倶楽部', 'スパワールド', '灘温泉', 2,
  '地上100mの展望足湯庭園から神戸の夜景を一望できる「神戸ハーバーランド温泉 万葉倶楽部」が入っています。', 1
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 39 AND question_order = 1);

INSERT INTO quizzes (spot_id, question_text, choice_1, choice_2, choice_3, choice_4, correct_choice, explanation, question_order)
SELECT 39,
  'プロメナ神戸の「プロメナ（Promena）」という言葉は、フランス語の「プロムナード（散歩道）」に由来しています。プロメナ神戸のすぐ横を通る、ガス灯が並ぶ並木道の名前は何でしょう？',
  'トアロード', 'フラワーロード', '鯉川筋', '神戸ガス燈通り', 4,
  'ケヤキ並木とレトロなガス灯が美しい「神戸ガス燈通り」に面しています。', 2
WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE spot_id = 39 AND question_order = 2);

COMMIT;