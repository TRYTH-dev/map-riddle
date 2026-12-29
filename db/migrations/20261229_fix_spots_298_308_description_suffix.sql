-- Issue #555: スポット298〜308の紹介文末尾に混入した文字数メモ「（N字）」を除去する
-- seed（db/seed_spots_quiz.sql / html/seed_spots_quiz.sql）の是正と対で適用すること。

UPDATE spots SET description = '南あわじ市神代地頭方に位置する真言宗寺院。緑豊かな山すそに位置し、古くから神代地区の信仰を集める歴史ある佇まいを誇る。' WHERE id = 298;
UPDATE spots SET description = '聖武天皇の勅願により全国に建立された国分寺の一つ。国指定重要文化財の木造釈迦如来坐像を本尊として祀り、古代の歴史を伝える。' WHERE id = 299;
UPDATE spots SET description = '世界の名画を原寸大の陶板で忠実に再現した美術館。システィーナ礼拝堂やモネの「大睡蓮」など千点以上の西洋名画を鑑賞できる。' WHERE id = 300;
UPDATE spots SET description = '鳴門公園内にあり、大鳴門橋の構造や鳴門海峡の渦潮のメカニズムを体感できる施設。VRや屋上展望台からの絶景も楽しめる。' WHERE id = 301;
UPDATE spots SET description = '大鳴門橋を間近に仰ぎ見る鳴門公園の代表的な展望地点。鳴門海峡を眼下に望み、ダイナミックな景観と周辺の土産物店で賑わう。' WHERE id = 302;
UPDATE spots SET description = '四国八十八箇所霊場の第1番札所。「一番さん」と親しまれ、お遍路の旅立ちの寺として白装束や巡礼用具を揃える巡礼者が絶えない。' WHERE id = 303;
UPDATE spots SET description = '「おおあささん」と親しまれる阿波国一宮。境内には樹齢千年以上とされる大楠がそびえ、第一次世界大戦俘虜が架けたドイツ橋もある。' WHERE id = 304;
UPDATE spots SET description = '第一次世界大戦時の板東俘虜収容所でのドイツ兵と地元民の心温まる交流を伝える博物館。アジア初となるベートーヴェン第九初演の地。' WHERE id = 305;
UPDATE spots SET description = '2022年に開業した体験型食のテーマパーク。鳴門金時やすだち、鳴門鯛などの特産グルメやスイーツが豊富に揃い大盛況を見せる。' WHERE id = 306;
UPDATE spots SET description = '鳴門市ゆかりの社会運動家・キリスト教伝道者である賀川豊彦の生涯と、生協運動や平和活動などの多彩な足跡を紹介する記念館。' WHERE id = 307;
UPDATE spots SET description = '鳴門市撫養町の妙見山に築かれた阿波九城の一つ。山頂からは撫養の市街地や海を一望でき、模擬天守がシンボルとして親しまれる。' WHERE id = 308;
