let appData = null;
let activeCategoryId = "all";

function localizeBadgeText(primaryText, fallbackText = "") {
  if (typeof KobeLanguage === "undefined" || typeof KobeLanguage.text !== "function") {
    return primaryText || fallbackText || "";
  }
  const translated = primaryText ? KobeLanguage.text(primaryText) : "";
  if (primaryText && translated && translated !== primaryText) {
    return translated;
  }
  if (fallbackText && fallbackText !== primaryText) {
    const fbTranslated = KobeLanguage.text(fallbackText);
    if (fbTranslated && fbTranslated !== fallbackText) {
      return fbTranslated;
    }
  }
  return translated || primaryText || fallbackText || "";
}

// SQLパース共通ヘルパー（splitSqlValues / stripSqlComments / extractSqlValueRows / extractSqlInsertRows / parseBadgeSqlRow）は script/common/sql-utils.js を利用

// ★【追加】badge.sql から全スポットのバッジ情報（画像パス・バッジ名）を抽出してマップ化
function parseAllBadgesSql(sql) {
  const badgeMap = {};
  const rows = extractSqlInsertRows(sql);

  for (const cols of rows) {
    const id = Number(cols[0]);
    if (!id || id < 1 || id > 39) continue;
    badgeMap[String(id)] = parseBadgeSqlRow(cols);
  }

  return badgeMap;
}

// ★【追加】DBの user_badges とも連動させる同期関数（DB取得成功時はDBを正として同期）
function mergeUserBadgesToLocalStorage(data, badgeSqlMap) {
  if (data && data.status === "ok" && Array.isArray(data.badges)) {
    const synced = {};

    data.badges.forEach(row => {
      const idStr = String(row.spot_id);
      const sqlBadge = badgeSqlMap[idStr];
      synced[idStr] = {
        isCollected: true,
        date: row.earned_date || "獲得済み",
        name: sqlBadge?.name || "",
        imagePath: sqlBadge?.imagePath || "",
        icon: sqlBadge?.icon || "🏅"
      };
    });

    localStorage.setItem("collectedStamps", JSON.stringify(synced));
  }
}

function renderBadgeLoadError(message, showRetry = true) {
  const grid = document.getElementById("stamp-grid");
  if (!grid) return;
  const retryHtml = showRetry
    ? `<button type="button" onclick="window.location.reload()" class="mt-3 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer">再読み込み</button>`
    : "";
  grid.innerHTML = `<div class="col-span-full py-10 px-4 text-center bg-white rounded-xl border border-red-200 text-red-600 text-sm font-medium">${message}${retryHtml ? `<div>${retryHtml}</div>` : ""}</div>`;
}

// 1. データ取得（badge.sql と DB API を並列取得し、クイズ成功で保存された分だけ .png バッジを表示）
async function loadData() {
  let badgeSqlMap = {};
  let badgeSqlFailed = false;
  let dbApiError = null;
  let dbBadgeData = null;

  try {
    const [badgeSqlResult, dbBadgesResult] = await Promise.all([
      fetch("badge.sql")
        .then(res => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.text();
        })
        .catch(err => {
          badgeSqlFailed = true;
          console.warn("badge.sql 読み込みスキップ:", err);
          return "";
        }),
      fetch("api/get_user_badges.php", { credentials: "include" })
        .then(async res => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .catch(err => {
          dbApiError = err;
          console.warn("DBバッジ同期スキップ（localStorageを使用）:", err);
          return null;
        })
    ]);

    if (badgeSqlResult) {
      badgeSqlMap = parseAllBadgesSql(badgeSqlResult);
    }
    dbBadgeData = dbBadgesResult;
    if (dbBadgeData) {
      mergeUserBadgesToLocalStorage(dbBadgeData, badgeSqlMap);
    }
  } catch (err) {
    console.error("スタンプ帳データ取得エラー:", err);
    renderBadgeLoadError("スタンプデータの読み込みに失敗しました。");
    return;
  }

  if (badgeSqlFailed && dbApiError) {
    renderBadgeLoadError("スタンプデータの読み込みに失敗しました。");
    return;
  }

  let saved = {};
  try {
    const parsed = JSON.parse(localStorage.getItem("collectedStamps") || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      saved = parsed;
    }
  } catch (_) {
    saved = {};
  }

 const baseStamps = [
    { id: 1, categoryId: 1, name: "神戸ポートタワー", shortArea: "港", icon: "🗼", lat: 34.6826, lng: 135.1867, tags: "ハーバーランド メリケンパーク ポートタワー" },
    { id: 2, categoryId: 1, name: "メリケンパーク", shortArea: "港", icon: "⚓", lat: 34.6820137, lng: 135.1884238, tags: "ハーバーランド 海" },
    { id: 3, categoryId: 1, name: "神戸ハーバーランド umie", shortArea: "港", icon: "🛍️", lat: 34.6795, lng: 135.1825, tags: "ハーバーランド ショッピング" },
    { id: 4, categoryId: 1, name: "南京町", shortArea: "元町", icon: "🥟", lat: 34.6882, lng: 135.1890, tags: "中華街 元町" },
    { id: 5, categoryId: 1, name: "神戸旧居留地", shortArea: "元町", icon: "🏛️", lat: 34.6872, lng: 135.1920, tags: "元町 三宮" },
    { id: 6, categoryId: 2, name: "生田神社", shortArea: "三宮", icon: "⛩️", lat: 34.6949, lng: 135.1907, tags: "三宮 神社" },
    { id: 7, categoryId: 2, name: "風見鶏の館", shortArea: "北野", icon: "🐓", lat: 34.7014, lng: 135.1895, tags: "北野異人館 異人館 北野" },
    { id: 8, categoryId: 2, name: "神戸布引ハーブ園", shortArea: "新神戸", icon: "🌿", lat: 34.71740, lng: 135.1912, tags: "新神戸 ロープウェイ" },
    { id: 9, categoryId: 4, name: "神戸どうぶつ王国", shortArea: "ポートアイランド", icon: "🦜", lat: 34.6545, lng: 135.2223, tags: "ポートアイランド 動物園" },
    { id: 10, categoryId: 3, name: "摩耶山 掬星台", shortArea: "摩耶", icon: "🌃", lat: 34.7339, lng: 135.2067, tags: "夜景 六甲 摩耶" },
    { id: 11, categoryId: 3, name: "六甲ガーデンテラス", shortArea: "六甲", icon: "🌄", lat: 34.7634, lng: 135.2464, tags: "六甲山 夜景" },
    { id: 12, categoryId: 3, name: "有馬温泉", shortArea: "有馬", icon: "♨️", lat: 34.7973, lng: 135.2478, tags: "温泉" },
    { id: 13, categoryId: 4, name: "神戸須磨シーワールド", shortArea: "須磨", icon: "🐋", lat: 34.6439, lng: 135.1282, tags: "須磨 水族館" },
    { id: 14, categoryId: 4, name: "王子動物園", shortArea: "灘", icon: "🐼", lat: 34.71000, lng: 135.21444, tags: "王子公園 動物園" },
    { id: 15, categoryId: 4, name: "灘浜サイエンススクエア", shortArea: "灘", icon: "🔬", lat: 34.701983, lng: 135.236542, tags: "灘 科学館" },
    { id: 16, categoryId: 1, name: "神戸海洋博物館", shortArea: "港", icon: "🚢", lat: 34.68278, lng: 135.18833, tags: "メリケンパーク カワサキワールド" },
    { id: 17, categoryId: 2, name: "萌黄の館", shortArea: "北野", icon: "🏡", lat: 34.700908, lng: 135.189228, tags: "北野異人館 異人館 北野" },
    { id: 18, categoryId: 2, name: "ラインの館", shortArea: "北野", icon: "🏠", lat: 34.701111, lng: 135.191183, tags: "北野異人館 異人館 北野" },
    { id: 19, categoryId: 2, name: "うろこの家・展望ギャラリー", shortArea: "北野", icon: "🏰", lat: 34.702944, lng: 135.190635, tags: "北野異人館 異人館 北野" },
    { id: 20, categoryId: 2, name: "英国館", shortArea: "北野", icon: "🇬🇧", lat: 34.700727, lng: 135.191164, tags: "北野異人館 異人館 北野" },
    { id: 21, categoryId: 2, name: "ベンの家", shortArea: "北野", icon: "🦌", lat: 34.700935, lng: 135.191532, tags: "北野異人館 異人館 北野" },
    { id: 22, categoryId: 2, name: "洋館長屋（仏蘭西館）", shortArea: "北野", icon: "🇫🇷", lat: 34.700850, lng: 135.191386, tags: "北野異人館 異人館 北野" },
    { id: 23, categoryId: 2, name: "山手八番館", shortArea: "北野", icon: "🪑", lat: 34.703030, lng: 135.191023, tags: "北野異人館 異人館 北野" },
    { id: 24, categoryId: 2, name: "北野外国人倶楽部", shortArea: "北野", icon: "🌍", lat: 34.703078, lng: 135.191351, tags: "北野異人館 異人館 北野" },
    { id: 25, categoryId: 2, name: "坂の上の異人館", shortArea: "北野", icon: "🏯", lat: 34.703165, lng: 135.191680, tags: "北野異人館 異人館 北野" },
    { id: 26, categoryId: 2, name: "神戸トリックアート 不思議な領事館", shortArea: "北野", icon: "🎨", lat: 34.700882, lng: 135.190862, tags: "北野異人館 異人館 北野" },
    { id: 27, categoryId: 2, name: "神戸北野美術館", shortArea: "北野", icon: "🖼️", lat: 34.701279, lng: 135.191461, tags: "北野異人館 異人館 北野 美術館" },
    { id: 28, categoryId: 2, name: "香りの家オランダ館", shortArea: "北野", icon: "🌷", lat: 34.702143, lng: 135.190590, tags: "北野異人館 異人館 北野" },
    { id: 29, categoryId: 2, name: "デンマーク館", shortArea: "北野", icon: "🇩🇰", lat: 34.702298, lng: 135.190489, tags: "北野異人館 異人館 北野" },
    { id: 30, categoryId: 2, name: "ウィーン・オーストリアの家", shortArea: "北野", icon: "🎻", lat: 34.702390, lng: 135.190761, tags: "北野異人館 異人館 北野" },
    { id: 31, categoryId: 2, name: "KOTO no HAKO KOBE", shortArea: "新神戸", icon: "🎭", lat: 34.704376, lng: 135.195169, tags: "新神戸" },
    { id: 32, categoryId: 1, name: "アトア（átoa）", shortArea: "港", icon: "🐠", lat: 34.683174, lng: 135.193628, tags: "新港突堤 水族館" },
    { id: 33, categoryId: 3, name: "市章山", shortArea: "山麓", icon: "🏔️", lat: 34.703278, lng: 135.180389, tags: "山 夜景" },
    { id: 34, categoryId: 3, name: "錨山", shortArea: "山麓", icon: "⚓", lat: 34.701826, lng: 135.179722, tags: "山 夜景" },
    { id: 35, categoryId: 3, name: "堂徳山", shortArea: "山麓", icon: "🌲", lat: 34.706198, lng: 135.182869, tags: "山" },
    { id: 36, categoryId: 4, name: "バンドー神戸青少年科学館", shortArea: "ポートアイランド", icon: "🪐", lat: 34.666111, lng: 135.218611, tags: "ポートアイランド 科学館" },
    { id: 37, categoryId: 1, name: "モザイク (mosaic)", shortArea: "港", icon: "🎡", lat: 34.678545, lng: 135.185016, tags: "ハーバーランド モザイク" },
    { id: 38, categoryId: 1, name: "ハーバーセンター", shortArea: "港", icon: "🛍️", lat: 34.67833, lng: 135.18028, tags: "ハーバーランド" },
    { id: 39, categoryId: 1, name: "プロメナ神戸", shortArea: "港", icon: "🛍️", lat: 34.679785, lng: 135.181007, tags: "ハーバーランド" },
    { id: 40, categoryId: 1, name: "兵庫県立舞子公園", shortArea: "垂水・舞子", icon: "🌉", lat: 34.631350, lng: 135.036650, tags: "公園・橋" },
    { id: 41, categoryId: 9, name: "西宮神社", shortArea: "西宮", icon: "⛩️", lat: 34.735680, lng: 135.334620, tags: "神社" },
    { id: 42, categoryId: 12, name: "海遊館", shortArea: "大阪港", icon: "🦈", lat: 34.654510, lng: 135.428990, tags: "水族館" },
    { id: 43, categoryId: 10, name: "大阪城天守閣", shortArea: "大阪城", icon: "🏯", lat: 34.687257, lng: 135.525855, tags: "城" },
    { id: 44, categoryId: 11, name: "通天閣", shortArea: "新世界", icon: "🗼", lat: 34.652499, lng: 135.506306, tags: "展望台" },
    { id: 45, categoryId: 11, name: "戎橋（えびすばし）", shortArea: "難波", icon: "🌉", lat: 34.668725, lng: 135.501297, tags: "繁華街" },
    { id: 46, categoryId: 5, name: "梅田スカイビル 空中庭園展望台", shortArea: "梅田", icon: "🏙️", lat: 34.705505, lng: 135.489614, tags: "展望台" },
    { id: 47, categoryId: 11, name: "ハルカス300（展望台）", shortArea: "天王寺", icon: "🏢", lat: 34.646523, lng: 135.513577, tags: "展望台" },
    { id: 48, categoryId: 12, name: "ユニバーサル・スタジオ・ジャパン", shortArea: "此花", icon: "🎢", lat: 34.665442, lng: 135.432338, tags: "エンタメ" },
    { id: 49, categoryId: 13, name: "兵庫県立公園あわじ花さじき", shortArea: "淡路島", icon: "🌼", lat: 34.597380, lng: 134.974680, tags: "花畑・展望" },
    { id: 50, categoryId: 13, name: "伊弉諾神宮", shortArea: "淡路島", icon: "⛩️", lat: 34.455780, lng: 134.863420, tags: "神社・歴史" },
    { id: 51, categoryId: 13, name: "洲本城跡", shortArea: "淡路島", icon: "🏯", lat: 34.337280, lng: 134.906120, tags: "城跡・展望" },
    { id: 52, categoryId: 13, name: "淡路ファームパーク イングランドの丘", shortArea: "淡路島", icon: "🐨", lat: 34.287420, lng: 134.787840, tags: "動物・公園" },
    { id: 53, categoryId: 13, name: "うずしおクルーズ", shortArea: "淡路島", icon: "🚢", lat: 34.244950, lng: 134.716320, tags: "クルーズ・海" },
    { id: 54, categoryId: 10, name: "大阪市中央公会堂", shortArea: "中之島", icon: "🏛️", lat: 34.694129, lng: 135.504635, tags: "中之島 建築 歴史" },
    { id: 55, categoryId: 10, name: "中之島公園", shortArea: "中之島", icon: "🌹", lat: 34.694078, lng: 135.509495, tags: "中之島 公園 夜景" },
    { id: 56, categoryId: 10, name: "大阪中之島美術館", shortArea: "中之島", icon: "🖼️", lat: 34.693221, lng: 135.492286, tags: "中之島 美術館" },
    { id: 57, categoryId: 10, name: "大阪天満宮", shortArea: "南森町", icon: "⛩️", lat: 34.696726, lng: 135.513031, tags: "南森町 神社" },
    { id: 58, categoryId: 10, name: "天神橋筋商店街", shortArea: "天満", icon: "🏮", lat: 34.700167, lng: 135.510644, tags: "天満 商店街 食べ歩き" },
    { id: 59, categoryId: 11, name: "道頓堀", shortArea: "難波", icon: "🐙", lat: 34.668706, lng: 135.501319, tags: "難波 ミナミ 繁華街" },
    { id: 60, categoryId: 11, name: "なんばパークス", shortArea: "難波", icon: "🛍️", lat: 34.661693, lng: 135.501577, tags: "難波 ショッピング 庭園" },
    { id: 61, categoryId: 11, name: "新世界", shortArea: "天王寺", icon: "🍢", lat: 34.651594, lng: 135.506214, tags: "天王寺 繁華街 食べ歩き" },
    { id: 62, categoryId: 11, name: "天王寺動物園", shortArea: "天王寺", icon: "🦁", lat: 34.651205, lng: 135.509080, tags: "天王寺 動物園" },
    { id: 63, categoryId: 12, name: "天保山ハーバービレッジ", shortArea: "大阪港", icon: "🎡", lat: 34.655644, lng: 135.432693, tags: "大阪港 ベイエリア 観覧車" },
    { id: 64, categoryId: 10, name: "万博記念公園", shortArea: "吹田", icon: "🌞", lat: 34.808733, lng: 135.532265, tags: "吹田 太陽の塔 公園" },
    { id: 65, categoryId: 10, name: "国立民族学博物館", shortArea: "吹田", icon: "🗿", lat: 34.812422, lng: 135.535998, tags: "吹田 博物館" },
    { id: 66, categoryId: 11, name: "百舌鳥古墳群", shortArea: "堺", icon: "🌿", lat: 34.564681, lng: 135.487234, tags: "堺 古墳 世界遺産" },
    { id: 67, categoryId: 14, name: "尼崎城", shortArea: "尼崎", icon: "🏯", lat: 34.7155, lng: 135.4235, tags: "尼崎 城 歴史" },
    { id: 68, categoryId: 14, name: "尼崎中央商店街", shortArea: "尼崎", icon: "🍜", lat: 34.7183, lng: 135.4178, tags: "尼崎 商店街 食べ歩き" },
    { id: 69, categoryId: 14, name: "尼崎えびす神社", shortArea: "尼崎", icon: "⛩️", lat: 34.7212, lng: 135.4165, tags: "尼崎 神社 えびす" },
    { id: 70, categoryId: 9, name: "阪急西宮ガーデンズ 本館", shortArea: "西宮", icon: "🛍️", lat: 34.7458, lng: 135.3618, tags: "西宮北口 ショッピング 庭園" },
    { id: 71, categoryId: 9, name: "甲子園歴史館", shortArea: "西宮", icon: "⚾", lat: 34.7212, lng: 135.3616, tags: "甲子園 野球 歴史館" },
    { id: 72, categoryId: 9, name: "北山緑化植物園", shortArea: "西宮", icon: "🌿", lat: 34.7695, lng: 135.3312, tags: "西宮 植物園 自然" },
    { id: 73, categoryId: 9, name: "夙川公園", shortArea: "西宮", icon: "🌸", lat: 34.7405, lng: 135.3422, tags: "夙川 公園 桜 散歩" },
    { id: 74, categoryId: 9, name: "兵庫県立甲山森林公園", shortArea: "西宮", icon: "⛰️", lat: 34.7698, lng: 135.3448, tags: "甲山 森林公園 ハイキング" },
    { id: 75, categoryId: 6, name: "魚の棚商店街（うおんたな）", shortArea: "明石", icon: "🐙", lat: 34.6476, lng: 134.9912, tags: "明石 商店街 食べ歩き" },
    { id: 76, categoryId: 15, name: "高砂海浜公園", shortArea: "高砂", icon: "🏖️", lat: 34.7397, lng: 134.7963, tags: "高砂 公園 海" },
    { id: 77, categoryId: 7, name: "姫路市立水族館", shortArea: "姫路", icon: "🐢", lat: 34.8194, lng: 134.6776, tags: "姫路 手柄山 水族館" },
    { id: 78, categoryId: 7, name: "的形海水浴場・潮干狩場", shortArea: "姫路", icon: "🐚", lat: 34.7779, lng: 134.7365, tags: "姫路 海水浴場 海" },
    { id: 79, categoryId: 7, name: "家島（いえしま）", shortArea: "姫路", icon: "🏝️", lat: 34.6736, lng: 134.5269, tags: "姫路 離島 クルーズ 海" },
    { id: 80, categoryId: 8, name: "赤穂御崎（きらきら坂）", shortArea: "赤穂", icon: "🌊", lat: 34.7254, lng: 134.4052, tags: "赤穂 岬 カフェ 海" }
];

  appData = {
    categories: [
      { id: 1, name: "ウォーターフロント" },
      { id: 2, name: "北野・三宮" },
      { id: 3, name: "六甲・有馬" },
      { id: 4, name: "灘・ベイエリア" },
      { id: 5, name: "梅田"},
      { id: 6, name: "明石"},
      { id: 7, name: "姫路"},
      { id: 8, name: "赤穂"},
      { id: 9, name: "西宮"},
      { id: 10, name: "大阪キタ・中心部" },   
      { id: 11, name: "大阪ミナミ・天王寺" }, 
      { id: 12, name: "大阪ベイエリア" },     
      { id: 13, name: "淡路島" },             
      { id: 14, name: "尼崎" },
      { id: 15, name: "高砂" }               
    ],
    
    stamps: baseStamps.map(stamp => {
      const idStr = String(stamp.id);
      const hit = saved[idStr];
      const sqlBadge = badgeSqlMap[idStr];

      if (hit && hit.isCollected) {
        // ★【修正】badge.sql の imagePath を最優先し、なければ保存済みパス → 命名規則パスの順で解決
        const paddedId = String(stamp.id).padStart(2, "0");
        const badgeImgPath =
          sqlBadge?.imagePath ||
          hit.imagePath ||
          `badgepng/${paddedId}_${stamp.name}.png`;

        return {
          ...stamp,
          canonicalName: stamp.name,
          name: sqlBadge?.name || stamp.name, // badge.sql側に名前があれば反映
          isCollected: true,
          date: hit.date || "獲得済み",
          badgeImg: badgeImgPath // ★【追加】renderStamps() で .png を表示するために必須
        };
      }
      return {
        ...stamp,
        canonicalName: stamp.name,
        name: sqlBadge?.name || stamp.name
      };
    })
  };

  renderApp();
  if (dbApiError) {
    const grid = document.getElementById("stamp-grid");
    if (grid) {
      grid.insertAdjacentHTML(
        "afterbegin",
        `<div id="badge-sync-error" class="col-span-full px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-2"><span>サーバーから獲得情報を取得できませんでした。</span><button type="button" onclick="window.location.reload()" class="px-2.5 py-1 rounded-md bg-amber-600 text-white font-semibold shrink-0 cursor-pointer">再読み込み</button></div>`
      );
    }
  }
}

// 2. 画面全体の描画更新
function renderApp() {
  renderSummary();
  renderFilters();
  renderStamps();
}

// 3. サマリー（一番上のカード）の更新
function renderSummary() {
  const total = appData.stamps.length;
  const collected = appData.stamps.filter(s => s.isCollected).length;
  const percent = total > 0 ? Math.round((collected / total) * 100) : 0;
  const remaining = total - collected;

  document.getElementById("summary-collected").innerText = collected;
  document.getElementById("summary-total").innerText = total;
  document.getElementById("summary-percent").innerText = `${percent}%`;
  document.getElementById("summary-progress-bar").style.width = `${percent}%`;

  document.getElementById("summary-remaining").innerText = remaining > 0
    ? `神戸完全制覇まであと ${remaining} 箇所`
    : `🎉 神戸完全制覇達成！`;
}

// 4. フィルタータブの生成
function renderFilters() {
  const container = document.getElementById("filter-container");
  const activeClass = "px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-600 text-white shrink-0 shadow-xs";
  const inactiveClass = "px-3 py-1.5 rounded-full text-xs font-medium bg-white text-slate-600 border border-slate-200 shrink-0 hover:bg-slate-50 transition";

  const allTotal = appData.stamps.length;
  let html = `<button onclick="changeFilter('all')" class="${activeCategoryId === "all" ? activeClass : inactiveClass}">すべて (${allTotal})</button>`;

  appData.categories.forEach(cat => {
    const catStamps = appData.stamps.filter(s => s.categoryId === cat.id);
    const catCollected = catStamps.filter(s => s.isCollected).length;
    const isActive = activeCategoryId === cat.id;

    html += `<button onclick="changeFilter(${cat.id})" class="${isActive ? activeClass : inactiveClass}">
              ${cat.name} (${catCollected}/${catStamps.length})
             </button>`;
  });

  container.innerHTML = html;
}

// 5. スタンプの生成
function renderStamps() {
  const container = document.getElementById("stamp-grid");
  let html = "";

  const displayStamps = activeCategoryId === "all"
    ? appData.stamps
    : appData.stamps.filter(s => s.categoryId === activeCategoryId);

  displayStamps.forEach(stamp => {
    const displayName = localizeBadgeText(stamp.name, stamp.canonicalName);
    if (stamp.isCollected && stamp.badgeImg) {
      
      html += `
        <div onclick="openBadgeModal(${stamp.id})" role="button" tabindex="0" class="cursor-pointer bg-white rounded-xl p-2.5 flex flex-col items-center justify-between text-center shadow-sm border border-emerald-100/90 relative overflow-hidden group hover:shadow-md transition active:scale-95 animate-fade-in">
          <span class="absolute top-1.5 right-1.5 text-[10px] font-semibold px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/50">${stamp.shortArea}</span>
          <div class="w-12 h-12 rounded-full bg-emerald-50/60 border-2 border-emerald-500/80 flex items-center justify-center shadow-inner relative mt-1 overflow-hidden p-1">
            <img src="${stamp.badgeImg}" alt="${displayName} バッジ"
                 onerror="this.style.display='none'; this.nextElementSibling.style.display='inline';"
                 class="w-full h-full object-contain select-none group-hover:scale-110 transition-transform" />
            <span style="display:none;" class="text-xl">${stamp.icon || "🏅"}</span>
            <div class="absolute inset-0 rounded-full stamp-shine pointer-events-none"></div>
          </div>
          <div class="mt-1.5 w-full">
            <span class="text-xs font-bold text-slate-800 block truncate">${displayName}</span>
            <span class="text-[10px] text-emerald-600 font-medium scale-90 block mt-0.5">${stamp.date}</span>
          </div>
        </div>`;
    } else {
      html += `
        <div onclick="openBadgeModal(${stamp.id})" role="button" tabindex="0" class="cursor-pointer bg-slate-100/70 border-2 border-dashed border-slate-300 rounded-xl p-2.5 flex flex-col items-center justify-between text-center min-h-[110px] relative hover:border-slate-400 transition animate-fade-in">
          <span class="absolute top-1.5 right-1.5 text-[10px] font-medium px-1 py-0.5 rounded bg-slate-200/60 text-slate-500">${stamp.shortArea}</span>
          <div class="w-11 h-11 rounded-full bg-slate-200/70 flex items-center justify-center text-slate-400 mt-1">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <rect height="10" rx="2" width="14" x="5" y="11"></rect><circle cx="12" cy="16" r="1.5"></circle><path d="M8 11V7a4 4 0 018 0v4"></path>
            </svg>
          </div>
          <div class="mt-1 w-full">
            <span class="text-xs font-medium text-slate-600 block truncate">${displayName}</span>
            <span class="text-[10px] text-slate-400 block mt-0.5">未獲得・接近で解放</span>
          </div>
        </div>`;
    }
  });

  container.innerHTML = html;
}

// 6. フィルター切り替え処理
function changeFilter(categoryId) {
  activeCategoryId = categoryId;
  renderFilters();
  renderStamps();
}

// 7. バッジ詳細モーダル制御
function openBadgeModal(stampId) {
  if (!appData || !Array.isArray(appData.stamps)) return;
  const stamp = appData.stamps.find(s => s.id === Number(stampId));
  if (!stamp) return;

  const modal = document.getElementById("badge-detail-modal");
  const areaEl = document.getElementById("modal-area-badge");
  const visualEl = document.getElementById("modal-badge-visual");
  const nameEl = document.getElementById("modal-spot-name");
  const statusEl = document.getElementById("modal-acquire-status");
  const descEl = document.getElementById("modal-spot-desc");
  if (!modal || !visualEl || !nameEl || !statusEl) return;

  const displayName = localizeBadgeText(stamp.name, stamp.canonicalName);
  if (areaEl) {
    areaEl.textContent = stamp.shortArea || "";
  }
  nameEl.textContent = displayName;

  visualEl.innerHTML = "";
  if (stamp.isCollected && stamp.badgeImg) {
    visualEl.className = "w-24 h-24 rounded-full bg-emerald-50/70 border-2 border-emerald-500/80 flex items-center justify-center shadow-inner mb-3 overflow-hidden p-2";
    const img = document.createElement("img");
    img.src = stamp.badgeImg;
    img.alt = `${stamp.name} バッジ`;
    img.className = "w-full h-full object-contain";
    img.onerror = () => {
      visualEl.innerHTML = `<span class="text-4xl">${stamp.icon || "🏅"}</span>`;
    };
    visualEl.appendChild(img);

    statusEl.textContent = stamp.date && stamp.date !== "獲得済み"
      ? `獲得済み（${stamp.date}）`
      : "獲得済み";
    statusEl.className = "text-xs font-semibold px-3 py-1 rounded-full mb-2 bg-emerald-50 text-emerald-700 border border-emerald-200";
  } else {
    visualEl.className = "w-24 h-24 rounded-full bg-slate-200/80 flex items-center justify-center text-slate-400 mb-3";
    visualEl.innerHTML = `<svg class="w-10 h-10" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><rect height="10" rx="2" width="14" x="5" y="11"></rect><circle cx="12" cy="16" r="1.5"></circle><path d="M8 11V7a4 4 0 018 0v4"></path></svg>`;

    statusEl.textContent = "未獲得";
    statusEl.className = "text-xs font-semibold px-3 py-1 rounded-full mb-2 bg-slate-100 text-slate-500 border border-slate-200";
  }

  if (descEl) {
    if (stamp.description) {
      descEl.textContent = stamp.description;
      descEl.classList.remove("hidden");
    } else {
      descEl.textContent = "";
      descEl.classList.add("hidden");
    }
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function closeBadgeModal() {
  const modal = document.getElementById("badge-detail-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

(function initBadgeModalEvents() {
  const modal = document.getElementById("badge-detail-modal");
  const closeBtn = document.getElementById("badge-modal-close");
  if (closeBtn) {
    closeBtn.addEventListener("click", closeBadgeModal);
  }
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        closeBadgeModal();
      }
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeBadgeModal();
    }
  });
})();

document.addEventListener("change", (event) => {
  if (event.target && event.target.matches("[data-language]") && appData) {
    setTimeout(() => renderApp(), 0);
  }
});

document.head.insertAdjacentHTML("beforeend", "<style>.animate-fade-in { animation: fadeIn 0.3s ease-out; } @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }</style>");
loadData();

(function () {
  const filterContainer = document.getElementById('filter-container');
  if (!filterContainer) return;

  // 1. JSで後から生成されるボタンにも自動で shrink-0 whitespace-nowrap を付与
  const observer = new MutationObserver(() => {
    filterContainer.querySelectorAll('button').forEach((btn) => {
      btn.classList.add('shrink-0', 'whitespace-nowrap');
    });
  });
  observer.observe(filterContainer, { childList: true });

  // 初期描画済みのボタンにも適用
  filterContainer.querySelectorAll('button').forEach((btn) => {
    btn.classList.add('shrink-0', 'whitespace-nowrap');
  });

  // 2. PCマウスホイールの上下操作で横スライド
  filterContainer.addEventListener('wheel', (e) => {
    if (e.deltaY !== 0) {
      e.preventDefault();
      filterContainer.scrollLeft += e.deltaY;
    }
  }, { passive: false });

  // 3. PCマウスドラッグでの横スライド対応
  let isDown = false;
  let startX = 0;
  let scrollLeft = 0;
  let isDragged = false;

  filterContainer.addEventListener('mousedown', (e) => {
    isDown = true;
    isDragged = false;
    startX = e.pageX - filterContainer.offsetLeft;
    scrollLeft = filterContainer.scrollLeft;
  });

  window.addEventListener('mouseup', () => {
    isDown = false;
  });

  filterContainer.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    const x = e.pageX - filterContainer.offsetLeft;
    const walk = x - startX;
    if (Math.abs(walk) > 5) isDragged = true;
    if (isDragged) {
      e.preventDefault();
      filterContainer.scrollLeft = scrollLeft - walk;
    }
  });

  // ドラッグ後の誤クリック防止 ＋ タップしたタブを中央へスライド
  filterContainer.addEventListener('click', (e) => {
    if (isDragged) {
      e.stopImmediatePropagation();
      isDragged = false;
      return;
    }
    const btn = e.target.closest('button');
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, true);
})();