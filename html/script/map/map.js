// =====================================
// 0. 画面レイアウト位置・サイズ調整機能 & ヘッダー制御
// =====================================
const appShell = document.getElementById("app-shell");
const layoutToggleBtn = document.getElementById("layout-toggle-btn");
const layoutDrawer = document.getElementById("layout-drawer");
const layoutResetBtn = document.getElementById("layout-reset-btn");
const headerBackBtn = document.getElementById("header-back-btn");

const rangeX = document.getElementById("range-x");
const rangeY = document.getElementById("range-y");
const rangeScale = document.getElementById("range-scale");
const valX = document.getElementById("val-x");
const valY = document.getElementById("val-y");
const valScale = document.getElementById("val-scale");

if (headerBackBtn) {
  headerBackBtn.addEventListener("click", () => {
    if (window.history.length > 1 && document.referrer) {
      window.history.back();
    } else {
      location.href = "index.html";
    }
  });
}

function attachLayoutBtnToHeader() {
  const headerControls = document.getElementById("top-header-controls");
  const langBox = document.querySelector(".map-language");
  if (!headerControls) return;

  if (langBox && langBox.parentElement !== headerControls) {
    const oldParent = langBox.parentElement;
    langBox.style.cssText = "position: static !important; top: auto !important; right: auto !important; bottom: auto !important; left: auto !important; transform: none !important; margin: 0 !important;";
    headerControls.appendChild(langBox);

    if (
      oldParent &&
      oldParent.children.length === 0 &&
      oldParent.id !== "app-shell" &&
      oldParent.tagName !== "SECTION"
    ) {
      oldParent.style.display = "none";
    }
  }

  if (layoutToggleBtn && layoutToggleBtn.parentElement !== headerControls) {
    layoutToggleBtn.style.cssText = "position: static !important; top: auto !important; right: auto !important; bottom: auto !important; left: auto !important; transform: none !important; width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center;";
    headerControls.appendChild(layoutToggleBtn);
  }

  if (layoutDrawer) {
    layoutDrawer.style.top = "10px";
  }
}

attachLayoutBtnToHeader();
window.addEventListener("DOMContentLoaded", attachLayoutBtnToHeader);
window.addEventListener("load", attachLayoutBtnToHeader);
setTimeout(attachLayoutBtnToHeader, 150);

const defaultPrefs = {
  frame: "full",
  pos: "top",
  x: 12,
  y: 14,
  scale: 100
};

let layoutPrefs = { ...defaultPrefs, ...JSON.parse(localStorage.getItem("mapLayoutPrefs") || "{}") };

function applyLayoutPrefs() {
  document.documentElement.style.setProperty("--ui-inset-x", `${layoutPrefs.x}px`);
  document.documentElement.style.setProperty("--ui-inset-y", `${layoutPrefs.y}px`);
  document.documentElement.style.setProperty("--ui-scale", layoutPrefs.scale / 100);

  if (rangeX) rangeX.value = layoutPrefs.x;
  if (rangeY) rangeY.value = layoutPrefs.y;
  if (rangeScale) rangeScale.value = layoutPrefs.scale;
  if (valX) valX.textContent = `${layoutPrefs.x}px`;
  if (valY) valY.textContent = `${layoutPrefs.y}px`;
  if (valScale) valScale.textContent = `${layoutPrefs.scale}%`;

  if (appShell) {
    appShell.classList.toggle("mode-mobile-frame", layoutPrefs.frame === "mobile");
    appShell.classList.toggle("search-bottom", layoutPrefs.pos === "bottom");
  }

  document.querySelectorAll(".frame-opt").forEach(btn => {
    const active = btn.dataset.frame === layoutPrefs.frame;
    btn.className = active
      ? "frame-opt py-1 rounded-md bg-white shadow-sm font-semibold"
      : "frame-opt py-1 rounded-md text-slate-600";
  });

  document.querySelectorAll(".pos-opt").forEach(btn => {
    const active = btn.dataset.pos === layoutPrefs.pos;
    btn.className = active
      ? "pos-opt py-1 rounded-md bg-white shadow-sm font-semibold"
      : "pos-opt py-1 rounded-md text-slate-600";
  });

  localStorage.setItem("mapLayoutPrefs", JSON.stringify(layoutPrefs));
  if (typeof map !== "undefined") {
    setTimeout(() => map.invalidateSize(), 260);
  }
}

if (layoutToggleBtn && layoutDrawer) {
  layoutToggleBtn.addEventListener("click", () => {
    layoutDrawer.classList.toggle("open");
  });
}

document.querySelectorAll(".frame-opt").forEach(btn => {
  btn.addEventListener("click", () => {
    layoutPrefs.frame = btn.dataset.frame;
    applyLayoutPrefs();
  });
});

document.querySelectorAll(".pos-opt").forEach(btn => {
  btn.addEventListener("click", () => {
    layoutPrefs.pos = btn.dataset.pos;
    applyLayoutPrefs();
  });
});

if (rangeX) {
  rangeX.addEventListener("input", (e) => {
    layoutPrefs.x = Number(e.target.value);
    applyLayoutPrefs();
  });
}

if (rangeY) {
  rangeY.addEventListener("input", (e) => {
    layoutPrefs.y = Number(e.target.value);
    applyLayoutPrefs();
  });
}

if (rangeScale) {
  rangeScale.addEventListener("input", (e) => {
    layoutPrefs.scale = Number(e.target.value);
    applyLayoutPrefs();
  });
}

if (layoutResetBtn) {
  layoutResetBtn.addEventListener("click", () => {
    layoutPrefs = { ...defaultPrefs };
    applyLayoutPrefs();
  });
}

// =====================================
// 0-2. 管理者専用：50m当たり判定 ON/OFF
// =====================================
let isRadius50mEnabled = true;

async function initAdminRadiusToggle() {
  const controlBox = document.getElementById("admin-radius-control");
  const checkbox = document.getElementById("toggle-radius-50m");
  const statusText = document.getElementById("radius-mode-status");
  if (!controlBox || !checkbox) return;

  function updateRadiusStatusLabel(enabled) {
    if (!statusText) return;
    statusText.textContent = enabled ? "ON（50m以内のみ）" : "OFF（当たり判定なし）";
    statusText.className = enabled
      ? "text-[11px] text-blue-600 font-semibold"
      : "text-[11px] text-amber-600 font-semibold";
  }

  function syncRadiusCircleVisibility(enabled) {
    if (!userRangeCircle) return;
    if (enabled) {
      if (!map.hasLayer(userRangeCircle)) {
        userRangeCircle.addTo(map);
      }
    } else {
      if (map.hasLayer(userRangeCircle)) {
        map.removeLayer(userRangeCircle);
      }
    }
  }

  try {
    const res = await fetch("api/retarn.php", { credentials: "include", cache: "no-store" });
    const data = await res.json();

    const email = (data?.user?.email || "").trim().toLowerCase();
    if ((data?.isLinked || data?.logged_in) && email === "tryth.dev@gmail.com") {
      controlBox.style.display = "flex";

      const saved = localStorage.getItem("admin_radius_50m");
      const initialEnabled = saved === null ? true : saved === "true";
      checkbox.checked = initialEnabled;
      isRadius50mEnabled = initialEnabled;
      updateRadiusStatusLabel(initialEnabled);
      syncRadiusCircleVisibility(initialEnabled);
      refreshKobeSpotPopups(currentUserPos);
      updateChallengeableSpotDock();
      loadPlaces(false);

      checkbox.addEventListener("change", () => {
        const enabled = checkbox.checked;
        isRadius50mEnabled = enabled;
        localStorage.setItem("admin_radius_50m", String(enabled));
        updateRadiusStatusLabel(enabled);
        syncRadiusCircleVisibility(enabled);

        refreshKobeSpotPopups(currentUserPos);
        loadPlaces(false);
      });
    } else {
      controlBox.style.display = "none";
      isRadius50mEnabled = true;
    }
  } catch (err) {
    console.error("ログインユーザー確認エラー:", err);
    controlBox.style.display = "none";
    isRadius50mEnabled = true;
  }
}

// =====================================
// 1. 地図を初期化（神戸周辺）
// =====================================
const map = L.map("map", {
  zoomControl: false
}).setView([34.7025, 135.1955], 15);

applyLayoutPrefs();

setTimeout(() => {
  map.invalidateSize();
}, 300);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution:
    '© <a href="https://www.openstreetmap.org/copyright">' +
    'OpenStreetMap 貢献者</a>'
}).addTo(map);

L.control.zoom({
  zoomInTitle: "拡大",
  zoomOutTitle: "縮小",
  position: "bottomright"
}).addTo(map);

// =====================================
// 距離判定・ポップアップ生成の共通ヘルパー
// =====================================
const DEFAULT_ALLOWED_RADIUS_M = 50;

function localizeSpotName(name) {
  if (!name) return "";
  return typeof KobeLanguage !== "undefined" && typeof KobeLanguage.text === "function"
    ? KobeLanguage.text(name)
    : name;
}

function getDistanceMeters(lat1, lng1, lat2, lng2) {
  return map.distance([lat1, lng1], [lat2, lng2]);
}

function buildSpotPopupElement({
  spotId,
  name,
  lat,
  lng,
  allowedRadiusM = DEFAULT_ALLOWED_RADIUS_M,
  presetDistanceM = null,
  userPos
}) {
  const popupContent = document.createElement("div");
  popupContent.className = "tourism-popup";

  const title = document.createElement("div");
  title.className = "tourism-title font-bold text-sm";
  title.textContent = localizeSpotName(name);
  popupContent.appendChild(title);

  const distBadge = document.createElement("div");
  distBadge.style.fontSize = "12px";
  distBadge.style.margin = "4px 0 8px";

  let distanceM = presetDistanceM;
  if (userPos && typeof userPos.lat === "number" && typeof userPos.lng === "number") {
    distanceM = getDistanceMeters(userPos.lat, userPos.lng, lat, lng);
  }

  const isWithinRange = distanceM !== null && distanceM <= allowedRadiusM;
  const canChallenge = !isRadius50mEnabled || isWithinRange;

  if (!isRadius50mEnabled) {
    distBadge.style.color = "#d97706";
    distBadge.style.fontWeight = "bold";
    distBadge.textContent = distanceM !== null
      ? `当たり判定OFF中（現在地から ${distanceM.toFixed(1)}m）`
      : "当たり判定OFF中（どこからでも挑戦可能）";
  } else if (distanceM === null) {
    distBadge.style.color = "#64748b";
    distBadge.textContent = gpsStatusMessage
      ? `現在地を取得できませんでした。${gpsStatusMessage}`
      : "現在地を取得中…（圏内で挑戦可能）";
  } else if (isWithinRange) {
    distBadge.style.color = "#15803d";
    distBadge.style.fontWeight = "bold";
    distBadge.textContent = `圏内OK！（現在地から ${distanceM.toFixed(1)}m）`;
  } else {
    distBadge.style.color = "#b91c1c";
    distBadge.textContent = `あと ${(distanceM - allowedRadiusM).toFixed(1)}m 近づこう（現在 ${distanceM.toFixed(1)}m）`;
  }
  popupContent.appendChild(distBadge);

  const quizButton = document.createElement("button");
  quizButton.type = "button";
  quizButton.style.width = "100%";
  quizButton.style.padding = "6px 10px";
  quizButton.style.borderRadius = "6px";
  quizButton.style.border = "none";
  quizButton.style.fontWeight = "bold";

  if (canChallenge) {
    quizButton.style.background = "#2563eb";
    quizButton.style.color = "#ffffff";
    quizButton.style.cursor = "pointer";
    quizButton.textContent = "クイズへ進む";

    quizButton.addEventListener("click", () => {
      if (isRadius50mEnabled) {
        const latestUserPos = currentUserPos || userPos;
        if (!latestUserPos) {
          alert("現在地を取得できていません。位置情報を許可してください。");
          return;
        }
        const latestDistance = getDistanceMeters(latestUserPos.lat, latestUserPos.lng, lat, lng);
        if (latestDistance > allowedRadiusM) {
          const msg = `ピンから離れています（現在 ${latestDistance.toFixed(1)}m / 許可 ${allowedRadiusM}m 以内）。`;
          alert(typeof KobeLanguage !== "undefined" ? KobeLanguage.text(msg) : msg);
          return;
        }
      }

      const activePos = currentUserPos || userPos;
      const qParams = new URLSearchParams({
        spot_id: spotId,
        name: name
      });
      if (activePos) {
        qParams.set("lat", activePos.lat);
        qParams.set("lng", activePos.lng);
      }
      location.href = `quiz.html?${qParams.toString()}`;
    });
  } else {
    quizButton.style.background = "#cbd5e1";
    quizButton.style.color = "#64748b";
    quizButton.style.cursor = "not-allowed";
    quizButton.textContent = `半径${allowedRadiusM}m以内で挑戦可能`;
    quizButton.disabled = true;
  }

  popupContent.appendChild(quizButton);
  return popupContent;
}

// =====================================
// 1-2. 神戸の観光地にピンを表示
// =====================================
const kobeSpots = [
    { id: "01", name: "神戸ポートタワー", area: "ベイエリア", lat: 34.6826, lng: 135.1867, tags: "ハーバーランド メリケンパーク ポートタワー" },
    { id: "02", name: "メリケンパーク", area: "ベイエリア", lat: 34.6820137, lng: 135.1884238, tags: "ハーバーランド 海" },
    { id: "03", name: "神戸ハーバーランド umie", area: "ベイエリア", lat: 34.6795, lng: 135.1825, tags: "ハーバーランド ショッピング" },
    { id: "04", name: "南京町", area: "グルメ・街並み", lat: 34.6882, lng: 135.1890, tags: "中華街 元町" },
    { id: "05", name: "神戸旧居留地", area: "歴史・街並み", lat: 34.6872, lng: 135.1920, tags: "元町 三宮" },
    { id: "06", name: "生田神社", area: "神社仏閣", lat: 34.6949, lng: 135.1907, tags: "三宮 神社" },
    { id: "07", name: "風見鶏の館", area: "歴史・建築", lat: 34.7014, lng: 135.1895, tags: "北野異人館 異人館 北野" },
    { id: "08", name: "神戸布引ハーブ園", area: "庭園・自然", lat: 34.71740, lng: 135.1912, tags: "新神戸 ロープウェイ" },
    { id: "09", name: "神戸どうぶつ王国", area: "動物園", lat: 34.6545, lng: 135.2223, tags: "ポートアイランド 動物園" },
    { id: "10", name: "摩耶山 掬星台", area: "展望・自然", lat: 34.7339, lng: 135.2067, tags: "夜景 六甲 摩耶" },
    { id: "11", name: "六甲ガーデンテラス", area: "展望・自然", lat: 34.7634, lng: 135.2464, tags: "六甲山 夜景" },
    { id: "12", name: "有馬温泉", area: "温泉", lat: 34.7973, lng: 135.2478, tags: "温泉" },
    { id: "13", name: "神戸須磨シーワールド", area: "水族館", lat: 34.6439, lng: 135.1282, tags: "須磨 水族館" },
    { id: "14", name: "王子動物園", area: "動物園", lat: 34.71000, lng: 135.21444, tags: "王子公園 動物園" },
    { id: "15", name: "灘浜サイエンススクエア", area: "科学館・学習", lat: 34.701983, lng: 135.236542, tags: "灘 科学館" },
    { id: "16", name: "神戸海洋博物館", area: "博物館・展示", lat: 34.68278, lng: 135.18833, tags: "メリケンパーク カワサキワールド" },
    { id: "17", name: "萌黄の館", area: "歴史・建築", lat: 34.700908, lng: 135.189228, tags: "北野異人館 異人館 北野" },
    { id: "18", name: "ラインの館", area: "歴史・建築", lat: 34.701111, lng: 135.191183, tags: "北野異人館 異人館 北野" },
    { id: "19", name: "うろこの家・展望ギャラリー", area: "歴史・建築", lat: 34.702944, lng: 135.190635, tags: "北野異人館 異人館 北野" },
    { id: "20", name: "英国館", area: "歴史・建築", lat: 34.700727, lng: 135.191164, tags: "北野異人館 異人館 北野" },
    { id: "21", name: "ベンの家", area: "歴史・建築", lat: 34.700935, lng: 135.191532, tags: "北野異人館 異人館 北野" },
    { id: "22", name: "洋館長屋（仏蘭西館）", area: "歴史・建築", lat: 34.700850, lng: 135.191386, tags: "北野異人館 異人館 北野" },
    { id: "23", name: "山手八番館", area: "歴史・建築", lat: 34.703030, lng: 135.191023, tags: "北野異人館 異人館 北野" },
    { id: "24", name: "北野外国人倶楽部", area: "歴史・建築", lat: 34.703078, lng: 135.191351, tags: "北野異人館 異人館 北野" },
    { id: "25", name: "坂の上の異人館", area: "歴史・建築", lat: 34.703165, lng: 135.191680, tags: "北野異人館 異人館 北野" },
    { id: "26", name: "神戸トリックアート 不思議な領事館", area: "ミュージアム", lat: 34.700882, lng: 135.190862, tags: "北野異人館 異人館 北野" },
    { id: "27", name: "神戸北野美術館", area: "美術館", lat: 34.701279, lng: 135.191461, tags: "北野異人館 異人館 北野 美術館" },
    { id: "28", name: "香りの家オランダ館", area: "歴史・建築", lat: 34.702143, lng: 135.190590, tags: "北野異人館 異人館 北野" },
    { id: "29", name: "デンマーク館", area: "歴史・建築", lat: 34.702298, lng: 135.190489, tags: "北野異人館 異人館 北野" },
    { id: "30", name: "ウィーン・オーストリアの家", area: "歴史・建築", lat: 34.702390, lng: 135.190761, tags: "北野異人館 異人館 北野" },
    { id: "31", name: "KOTO no HAKO KOBE", area: "ショッピング", lat: 34.704376, lng: 135.195169, tags: "新神戸" },
    { id: "32", name: "アトア（átoa）", area: "水族館", lat: 34.683174, lng: 135.193628, tags: "新港突堤 水族館" },
    { id: "33", name: "市章山", area: "展望・自然", lat: 34.703278, lng: 135.180389, tags: "山 夜景" },
    { id: "34", name: "錨山", area: "展望・自然", lat: 34.701826, lng: 135.179722, tags: "山 夜景" },
    { id: "35", name: "堂徳山", area: "展望・自然", lat: 34.706198, lng: 135.182869, tags: "山" },
    { id: "36", name: "バンドー神戸青少年科学館", area: "科学館・学習", lat: 34.666111, lng: 135.218611, tags: "ポートアイランド 科学館" },
    { id: "37", name: "モザイク (mosaic)", area: "ベイエリア", lat: 34.678545, lng: 135.185016, tags: "ハーバーランド モザイク" },
    { id: "38", name: "ハーバーセンター", area: "ショッピング", lat: 34.67833, lng: 135.18028, tags: "ハーバーランド" },
    { id: "39", name: "プロメナ神戸", area: "ショッピング", lat: 34.679785, lng: 135.181007, tags: "ハーバーランド" },
    { id: "40", name: "兵庫県立舞子公園", area: "展望・自然", lat: 34.631350, lng: 135.036650, tags: "公園・橋" },
    { id: "41", name: "西宮神社", area: "歴史・文化", lat: 34.735680, lng: 135.334620, tags: "神社" },
    { id: "42", name: "海遊館", area: "港・ウォーターフロント", lat: 34.654510, lng: 135.428990, tags: "水族館" },
    { id: "43", name: "大阪城天守閣", area: "歴史・文化", lat: 34.687257, lng: 135.525855, tags: "城" },
    { id: "44", name: "通天閣", area: "街歩き・展望", lat: 34.652499, lng: 135.506306, tags: "展望台" },
    { id: "45", name: "戎橋（えびすばし）", area: "街歩き・グルメ", lat: 34.668725, lng: 135.501297, tags: "繁華街" },
    { id: "46", name: "梅田スカイビル 空中庭園展望台", area: "展望・夜景", lat: 34.705505, lng: 135.489614, tags: "展望台" },
    { id: "47", name: "ハルカス300（展望台）", area: "展望・夜景", lat: 34.646523, lng: 135.513577, tags: "展望台" },
    { id: "48", name: "ユニバーサル・スタジオ・ジャパン", area: "テーマパーク", lat: 34.665442, lng: 135.432338, tags: "エンタメ" },
    { id: "49", name: "兵庫県立公園あわじ花さじき", area: "展望・自然", lat: 34.597380, lng: 134.974680, tags: "花畑・展望" },
    { id: "50", name: "伊弉諾神宮", area: "歴史・文化", lat: 34.455780, lng: 134.863420, tags: "神社・歴史" },
    { id: "51", name: "洲本城跡", area: "歴史・文化", lat: 34.337280, lng: 134.906120, tags: "城跡・展望" },
    { id: "52", name: "淡路ファームパーク イングランドの丘", area: "展望・自然", lat: 34.287420, lng: 134.787840, tags: "動物・公園" },
    { id: "53", name: "うずしおクルーズ", area: "港・ウォーターフロント", lat: 34.244950, lng: 134.716320, tags: "クルーズ・海" },
    { id: "54", name: "大阪市中央公会堂", area: "歴史・建築", lat: 34.694129, lng: 135.504635, tags: "中之島 建築 歴史" },
    { id: "55", name: "中之島公園", area: "庭園・自然", lat: 34.694078, lng: 135.509495, tags: "中之島 公園 夜景" },
    { id: "56", name: "大阪中之島美術館", area: "美術館", lat: 34.693221, lng: 135.492286, tags: "中之島 美術館" },
    { id: "57", name: "大阪天満宮", area: "神社仏閣", lat: 34.696726, lng: 135.513031, tags: "南森町 神社" },
    { id: "58", name: "天神橋筋商店街", area: "グルメ・街並み", lat: 34.700167, lng: 135.510644, tags: "天満 商店街 食べ歩き" },
    { id: "59", name: "道頓堀", area: "グルメ・街並み", lat: 34.668706, lng: 135.501319, tags: "難波 ミナミ 繁華街" },
    { id: "60", name: "なんばパークス", area: "ショッピング", lat: 34.661693, lng: 135.501577, tags: "難波 ショッピング 庭園" },
    { id: "61", name: "新世界", area: "グルメ・街並み", lat: 34.651594, lng: 135.506214, tags: "天王寺 繁華街 食べ歩き" },
    { id: "62", name: "天王寺動物園", area: "動物園", lat: 34.651205, lng: 135.509080, tags: "天王寺 動物園" },
    { id: "63", name: "天保山ハーバービレッジ", area: "ベイエリア", lat: 34.655644, lng: 135.432693, tags: "大阪港 ベイエリア 観覧車" },
    { id: "64", name: "万博記念公園", area: "庭園・自然", lat: 34.808733, lng: 135.532265, tags: "吹田 太陽の塔 公園" },
    { id: "65", name: "国立民族学博物館", area: "博物館・展示", lat: 34.812422, lng: 135.535998, tags: "吹田 博物館" },
    { id: "66", name: "百舌鳥古墳群", area: "歴史・文化", lat: 34.564681, lng: 135.487234, tags: "堺 古墳 世界遺産" },
    { id: "67", name: "尼崎城", area: "歴史・建築", lat: 34.7155, lng: 135.4235, tags: "尼崎 城 歴史" },
    { id: "68", name: "尼崎中央商店街", area: "グルメ・街並み", lat: 34.7183, lng: 135.4178, tags: "尼崎 商店街 食べ歩き" },
    { id: "69", name: "尼崎えびす神社", area: "神社仏閣", lat: 34.7212, lng: 135.4165, tags: "尼崎 神社 えびす" },
    { id: "70", name: "阪急西宮ガーデンズ 本館", area: "ショッピング", lat: 34.7458, lng: 135.3618, tags: "西宮北口 ショッピング 庭園" },
    { id: "71", name: "甲子園歴史館", area: "博物館・展示", lat: 34.7212, lng: 135.3616, tags: "甲子園 野球 歴史館" },
    { id: "72", name: "北山緑化植物園", area: "庭園・自然", lat: 34.7695, lng: 135.3312, tags: "西宮 植物園 自然" },
    { id: "73", name: "夙川公園", area: "庭園・自然", lat: 34.7405, lng: 135.3422, tags: "夙川 公園 桜 散歩" },
    { id: "74", name: "兵庫県立甲山森林公園", area: "展望・自然", lat: 34.7698, lng: 135.3448, tags: "甲山 森林公園 ハイキング" },
    { id: "75", name: "魚の棚商店街（うおんたな）", area: "グルメ・街並み", lat: 34.6476, lng: 134.9912, tags: "明石 商店街 食べ歩き" },
    { id: "76", name: "高砂海浜公園", area: "展望・自然", lat: 34.7397, lng: 134.7963, tags: "高砂 公園 海" },
    { id: "77", name: "姫路市立水族館", area: "水族館", lat: 34.8194, lng: 134.6776, tags: "姫路 手柄山 水族館" },
    { id: "78", name: "的形海水浴場・潮干狩場", area: "展望・自然", lat: 34.7779, lng: 134.7365, tags: "姫路 海水浴場 海" },
    { id: "79", name: "家島（いえしま）", area: "展望・自然", lat: 34.6736, lng: 134.5269, tags: "姫路 離島 クルーズ 海" },
    { id: "80", name: "赤穂御崎（きらきら坂）", area: "展望・自然", lat: 34.7254, lng: 134.4052, tags: "赤穂 岬 カフェ 海" }
  ];
let activeAreaFilter = "all";
// エリア絞り込みを切り替えた直後の loadPlaces でだけ、結果が画面内に入るよう地図を合わせる
let pendingAreaFit = false;
const knownApiCategories = new Set();

function getAreaFilterOptions() {
  const seen = new Set();
  const options = [];
  kobeSpots.forEach((s) => {
    if (s.area && !seen.has(s.area)) {
      seen.add(s.area);
      options.push(s.area);
    }
  });
  knownApiCategories.forEach((cat) => {
    if (cat && !seen.has(cat)) {
      seen.add(cat);
      options.push(cat);
    }
  });
  return options;
}

function renderAreaFilterChips() {
  const container = document.getElementById("area-filter-chips");
  if (!container) return;

  const categories = getAreaFilterOptions();
  container.innerHTML = "";

  const createChip = (value, labelText) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.areaValue = value;
    const isActive = activeAreaFilter === value;
    btn.className = isActive
      ? "px-2.5 py-1 rounded-full font-semibold bg-blue-600 text-white shrink-0 shadow-xs cursor-pointer transition-colors"
      : "px-2.5 py-1 rounded-full font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 shrink-0 cursor-pointer transition-colors";
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    btn.textContent = labelText;
    btn.addEventListener("click", () => {
      activeAreaFilter = value;
      pendingAreaFit = true;
      renderAreaFilterChips();
      loadPlaces(false);
    });
    return btn;
  };

  container.appendChild(createChip("all", localizeSpotName("すべて")));
  categories.forEach((cat) => {
    container.appendChild(createChip(cat, localizeSpotName(cat)));
  });
}

const kobeMarkers = L.layerGroup().addTo(map);
const kobeMarkerEntries = [];

// 通常スポットに使う青いピンアイコン
const defaultPinIcon = L.icon({
  iconUrl: "assets/pins/pin-default.svg",
  className: "custom-default-pin",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28]
});

// 検索ヒット・一覧選択時に使う「青のまま2倍サイズ（56×56）」のピンアイコン
const defaultPinLargeIcon = L.divIcon({
  className: "custom-default-pin-large",
  html: `
    <div style="width: 56px; height: 56px; display: flex; align-items: center; justify-content: center; pointer-events: none;">
      <img
        src="assets/pins/pin-default.svg"
        alt=""
        style="width: 56px !important; height: 56px !important; max-width: none !important; max-height: none !important; display: block;"
      />
    </div>
  `,
  iconSize: [56, 56],
  iconAnchor: [28, 56],
  popupAnchor: [0, -56]
});

// 選択中ピンの座標（再描画や移動後でも確実に2倍サイズを維持するための状態）
let selectedLatLng = null;

function isSameSpotLatLng(latLngA, latLngB) {
  if (!latLngA || !latLngB) return false;
  return L.latLng(latLngA).distanceTo(L.latLng(latLngB)) < 1;
}

function forceMarkerDomSize(marker, isLarge) {
  if (!marker) return;
  const el = marker.getElement();
  if (!el) return;

  const size = isLarge ? 56 : 28;
  el.style.setProperty("width", `${size}px`, "important");
  el.style.setProperty("height", `${size}px`, "important");
  el.style.setProperty("margin-left", `-${size / 2}px`, "important");
  el.style.setProperty("margin-top", `-${size}px`, "important");
  el.style.setProperty("z-index", isLarge ? "1000" : "", "important");

  const wrapper = el.querySelector("div");
  if (wrapper) {
    wrapper.style.setProperty("width", `${size}px`, "important");
    wrapper.style.setProperty("height", `${size}px`, "important");
  }

  const img = el.tagName === "IMG" ? el : el.querySelector("img");
  if (img) {
    img.style.setProperty("width", `${size}px`, "important");
    img.style.setProperty("height", `${size}px`, "important");
    img.style.setProperty("max-width", "none", "important");
    img.style.setProperty("max-height", "none", "important");
  }
}

function applyPinSizeToAllMarkers(targetLatLng = selectedLatLng) {
  const allMarkers = [
    ...kobeMarkerEntries.map((e) => e.marker),
    ...apiMarkerEntries.map((e) => e.marker)
  ];

  allMarkers.forEach((m) => {
    const meta = m._pinMeta || {};
    const shouldBeLarge = Boolean(targetLatLng && isSameSpotLatLng(m.getLatLng(), targetLatLng));

    if (meta.isAcquired) {
      m.setIcon(getAcquiredBadgeIcon(meta.spotId, meta.spotName, shouldBeLarge));
    } else {
      m.setIcon(shouldBeLarge ? defaultPinLargeIcon : defaultPinIcon);
      requestAnimationFrame(() => forceMarkerDomSize(m, shouldBeLarge));
      setTimeout(() => forceMarkerDomSize(m, shouldBeLarge), 80);
    }

    if (shouldBeLarge && typeof m.setZIndexOffset === "function") {
      m.setZIndexOffset(1000);
    } else if (typeof m.setZIndexOffset === "function") {
      m.setZIndexOffset(0);
    }
  });
}

// =====================================
// 獲得済みスポット用：バッジ画像ピン生成 & アカウント別同期
// =====================================
const STAMP_USER_KEY = "collectedStampsOwnerId";

// 獲得済みスポットに使うグレーのピンアイコン
const acquiredPinIcon = L.icon({
  iconUrl: "assets/pins/pin-acquired.svg",
  className: "custom-acquired-pin",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28]
});

const acquiredSpotIds = new Set();
const badgeImageMap = {}; // { "1": "assets/badges/spot_01.png", ... }
const badgeIconCache = new Map();

function splitSqlValuesSimple(str) {
  return (str.match(/(['"])(?:\\.|''|""|(?!\1)[\s\S])*\1|[^,\s][^,]*/g) || []).map(v => {
    v = v.trim();
    if ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"'))) {
      const quote = v[0];
      return v.slice(1, -1).replace(new RegExp(quote + quote, "g"), quote);
    }
    return v === "NULL" ? null : v;
  });
}

async function loadBadgeSqlMap() {
  try {
    const res = await fetch("badge.sql");
    if (!res.ok) return;
    const sql = await res.text();
    const cleanSql = sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

    const registerRow = (cols) => {
      const id = Number(cols[0]);
      if (!id || id < 1) return;
      const col3 = cols[3] || "";
      if (/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(col3) || col3.includes("/")) {
        badgeImageMap[String(id)] = col3;
      }
    };

    const valuesRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w*[`"]?[\s\S]*?VALUES\s*([\s\S]*?)(?:ON\s+DUPLICATE|;)/gi;
    let vMatch;
    while ((vMatch = valuesRegex.exec(cleanSql)) !== null) {
      const rowMatches = vMatch[1].match(/\((?:[^()'"]|'[^']*'|"[^"]*")*\)/g) || [];
      for (const rowStr of rowMatches) {
        registerRow(splitSqlValuesSimple(rowStr.slice(1, -1)));
      }
    }

    const selectRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w*[`"]?[\s\S]*?SELECT\s+([\s\S]*?)\s+WHERE\s+NOT\s+EXISTS[\s\S]*?;/gi;
    let sMatch;
    while ((sMatch = selectRegex.exec(cleanSql)) !== null) {
      registerRow(splitSqlValuesSimple(sMatch[1]));
    }

    badgeIconCache.clear();
    if (acquiredSpotIds.size > 0) {
      loadPlaces(false);
    }
  } catch (err) {
    console.warn("badge.sql 読み込みスキップ:", err);
  }
}

function resolveBadgeImageUrl(spotId, spotName = "") {
  const numId = Number(spotId);
  const key = String(numId);
  if (badgeImageMap[key]) {
    return badgeImageMap[key];
  }
  const foundSpot = kobeSpots.find(s => Number(s.id) === numId);
  const resolvedName = spotName || foundSpot?.name || "";
  const paddedId = String(numId).padStart(2, "0");
  return `assets/badges/spot_${paddedId}.png`;
}

function getAcquiredBadgeIcon(spotId, spotName = "", isHighlighted = false) {
  const imgUrl = resolveBadgeImageUrl(spotId, spotName);
  const cacheKey = `${Number(spotId)}_${imgUrl}_${isHighlighted ? "1" : "0"}`;
  if (badgeIconCache.has(cacheKey)) {
    return badgeIconCache.get(cacheKey);
  }

  const circleSize = isHighlighted ? 64 : 40;
  const totalWidth = isHighlighted ? 68 : 42;
  const totalHeight = isHighlighted ? 76 : 48;
  const borderColor = isHighlighted ? "#ef4444" : "#10b981";
  const ringShadow = isHighlighted
    ? "0 0 0 4px rgba(239,68,68,0.35), 0 6px 14px rgba(0,0,0,0.4)"
    : "0 3px 8px rgba(0,0,0,0.35)";

  const icon = L.divIcon({
    className: "custom-badge-pin",
    html: `
      <div style="position: relative; width: ${totalWidth}px; height: ${totalHeight}px; display: flex; flex-direction: column; align-items: center;">
        <div style="
          width: ${circleSize}px;
          height: ${circleSize}px;
          border-radius: 9999px;
          background: #ffffff;
          border: 3px solid ${borderColor};
          box-shadow: ${ringShadow};
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2px;
        ">
          <img
            src="${imgUrl}"
            alt="獲得バッジ"
            style="width: 100%; height: 100%; object-fit: contain; display: block;"
            onerror="this.style.display='none'; this.nextElementSibling.style.display='inline';"
          />
          <span style="display: none; font-size: ${isHighlighted ? 28 : 20}px; line-height: 1;">🏅</span>
        </div>
        <div style="
          width: 0;
          height: 0;
          border-left: ${isHighlighted ? 8 : 6}px solid transparent;
          border-right: ${isHighlighted ? 8 : 6}px solid transparent;
          border-top: ${isHighlighted ? 11 : 8}px solid ${borderColor};
          margin-top: -1px;
        "></div>
      </div>
    `,
    iconSize: [totalWidth, totalHeight],
    iconAnchor: [totalWidth / 2, totalHeight],
    popupAnchor: [0, -(totalHeight - 2)]
  });

  badgeIconCache.set(cacheKey, icon);
  return icon;
}

async function loadAcquiredSpotIds() {
  try {
    const res = await fetch("api/get_user_badges.php", {
      credentials: "include",
      cache: "no-store"
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.status !== "ok") return;

    acquiredSpotIds.clear();

    // 1. アカウントと紐づいている（ログイン中）場合：DBのデータだけを正とする
    if (data.logged_in && data.user_id) {
      localStorage.setItem(STAMP_USER_KEY, String(data.user_id));
      const rebuiltStamps = {};

      (data.badges || []).forEach((b) => {
        const id = Number(b.spot_id);
        if (id > 0) {
          acquiredSpotIds.add(id);
          rebuiltStamps[String(id)] = {
            isCollected: true,
            date: b.earned_date || "獲得済み"
          };
        }
      });

      localStorage.setItem("collectedStamps", JSON.stringify(rebuiltStamps));
      loadPlaces(false);
      return;
    }

    // 2. アカウントと紐づいていない（未ログイン・連携解除後）場合：ローカルも必ず空にする
    localStorage.removeItem("collectedStamps");
    localStorage.removeItem(STAMP_USER_KEY);
    loadPlaces(false);
  } catch (err) {
    console.warn("獲得済みバッジ取得スキップ:", err);
  }
}

function refreshKobeSpotPopups(userPos = null) {
  kobeMarkerEntries.forEach(({ spot, marker }) => {
    const popupEl = buildSpotPopupElement({
      spotId: spot.id,
      name: spot.name,
      lat: spot.lat,
      lng: spot.lng,
      allowedRadiusM: DEFAULT_ALLOWED_RADIUS_M,
      userPos
    });
    marker.setPopupContent(popupEl);
  });

  apiMarkerEntries.forEach(({ spot, allowedRadiusM, presetDistanceM, marker }) => {
    const popupEl = buildSpotPopupElement({
      spotId: spot.spot_id,
      name: spot.name,
      lat: spot.latitude,
      lng: spot.longitude,
      allowedRadiusM,
      presetDistanceM,
      userPos
    });
    marker.setPopupContent(popupEl);
  });
}

function renderKobeSpots(highlightedKeys = null) {
  kobeMarkers.clearLayers();
  kobeMarkerEntries.length = 0;

  kobeSpots.forEach((spot) => {
    if (activeAreaFilter !== "all" && spot.area !== activeAreaFilter) {
      return;
    }

    const key = `kobe_${spot.id}_${spot.name}`;
    const spotLatLng = L.latLng(spot.lat, spot.lng);
    const isMatched =
      (highlightedKeys instanceof Set && highlightedKeys.has(key)) ||
      (selectedLatLng !== null && isSameSpotLatLng(spotLatLng, selectedLatLng));
    const isAcquired = acquiredSpotIds.has(Number(spot.id));

    let markerOptions;
    if (isAcquired) {
      markerOptions = { icon: getAcquiredBadgeIcon(spot.id, spot.name, isMatched) };
    } else if (isMatched) {
      markerOptions = { icon: defaultPinLargeIcon };
    } else {
      markerOptions = { icon: defaultPinIcon };
    }

    const marker = L.marker([spot.lat, spot.lng], markerOptions);
    marker._pinMeta = {
      key,
      spotId: spot.id,
      spotName: spot.name,
      isAcquired
    };

    if (isMatched && typeof marker.setZIndexOffset === "function") {
      marker.setZIndexOffset(1000);
    }

    const popupEl = buildSpotPopupElement({
      spotId: spot.id,
      name: spot.name,
      lat: spot.lat,
      lng: spot.lng,
      allowedRadiusM: DEFAULT_ALLOWED_RADIUS_M,
      userPos: currentUserPos
    });
    marker.bindPopup(popupEl, {
      maxWidth: 400,
      closeButton: true,
      autoPan: true
    });
    marker.addTo(kobeMarkers);

    if (!isAcquired && isMatched) {
      requestAnimationFrame(() => forceMarkerDomSize(marker, true));
    }

    kobeMarkerEntries.push({ spot, marker, key });
  });

  return kobeMarkerEntries;
}

// =====================================
// 2. PHP API設定 & 現在地（GPS）追跡
// =====================================
const API_URL = "api/spots.php";
const markers = L.layerGroup().addTo(map);
const apiMarkerEntries = [];
let requestNumber = 0;
// =====================================
// 検索前の地図位置・ズームを保存
// =====================================
let searchReturnView = null;

function saveSearchReturnView() {
  if (searchReturnView !== null) return;

  const center = map.getCenter();

  searchReturnView = {
    center: L.latLng(center.lat, center.lng),
    zoom: map.getZoom()
  };
}

// =====================================
// 検索前の地図位置・ズームに戻す
// =====================================
function restoreSearchReturnView() {
  if (searchReturnView === null) return;

  const savedView = searchReturnView;
  searchReturnView = null;

  map.setView(savedView.center, savedView.zoom, {
    animate: true
  });
}
// 再描画（loadPlaces）でマーカーが作り直されても、開いているポップアップを
// 同じスポットで開き直すための追跡状態
let openPopupMarkerKey = null;
// 検索クリアなど「意図的にポップアップを閉じた」直後の loadPlaces で
// 復元が走らないようにするためのフラグ（loadPlaces の開始時に消費される）
let suppressNextPopupRestore = false;
// 検索結果0件のときに表示するメッセージ。0件分岐では通常表示へ戻すため
// 検索語がクリアされ、その後の再描画（地図移動に伴う loadPlaces）で
// ステータスが通常表示の文言に上書きされてしまう。メッセージを保持し、
// 次の検索が始まるまで通常表示の再描画でもこの文言を表示し続ける。
let searchNoResultMessage = null;
map.on("popupopen", (e) => {
  const src = e.popup && e.popup._source;
  openPopupMarkerKey = src && src._pinMeta ? src._pinMeta.key : null;
});
map.on("popupclose", () => {
  openPopupMarkerKey = null;
});

function reopenPopupByKey(key) {
  if (!key) return;
  const allEntries = [...kobeMarkerEntries, ...apiMarkerEntries];
  const found = allEntries.find((e) => e.key === key);
  if (found) {
    found.marker.openPopup();
  }
}

const status = document.getElementById("status");
const keyword = document.getElementById("keyword");
const searchButton = document.getElementById("search-button");
const locateButton = document.getElementById("locate-button");

let currentUserPos = null;
let gpsStatusMessage = null;
let userMarker = null;
let userRangeCircle = null;
let firstGpsFix = true;

renderKobeSpots();

function updateUserLocation(lat, lng, centerMap = false) {
  currentUserPos = { lat, lng };
  gpsStatusMessage = null;

  if (!userMarker) {
    userMarker = L.circleMarker([lat, lng], {
      radius: 8,
      fillColor: "#2563eb",
      color: "#ffffff",
      weight: 2,
      opacity: 1,
      fillOpacity: 0.9
    }).addTo(map).bindPopup("あなたの現在地");

    userRangeCircle = L.circle([lat, lng], {
      radius: DEFAULT_ALLOWED_RADIUS_M,
      color: "#2563eb",
      fillColor: "#3b82f6",
      fillOpacity: 0.15,
      weight: 1
    });
    if (isRadius50mEnabled) {
      userRangeCircle.addTo(map);
    }
  } else {
    userMarker.setLatLng([lat, lng]);
    userRangeCircle.setLatLng([lat, lng]);
    userRangeCircle.setRadius(DEFAULT_ALLOWED_RADIUS_M);
    if (isRadius50mEnabled && !map.hasLayer(userRangeCircle)) {
      userRangeCircle.addTo(map);
    } else if (!isRadius50mEnabled && map.hasLayer(userRangeCircle)) {
      map.removeLayer(userRangeCircle);
    }
  }

  refreshKobeSpotPopups(currentUserPos);

  if (firstGpsFix || centerMap) {
    map.setView([lat, lng], 18);
    firstGpsFix = false;
    loadPlaces(false);
  }
   refreshKobeSpotPopups(currentUserPos);
  updateChallengeableSpotDock();
}

if ("geolocation" in navigator) {
  navigator.geolocation.watchPosition(
    (pos) => {
      updateUserLocation(pos.coords.latitude, pos.coords.longitude, false);
    },
    (err) => {
      console.warn("GPSエラー:", err);
      const gpsMessages = {
        1: "位置情報の利用が許可されていません。ブラウザの設定で位置情報を許可してください。",
        2: "現在地を特定できませんでした。電波の届く場所で再度お試しください。",
        3: "現在地の取得がタイムアウトしました。しばらくして再度お試しください。"
      };
      gpsStatusMessage = gpsMessages[err.code] || "現在地の取得に失敗しました。位置情報の設定を確認してください。";
      if (!currentUserPos) {
        // 開いているポップアップ内の表示を「取得中…」から失敗案内へ切り替える
        refreshKobeSpotPopups(null);
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 10000
    }
  );
}

if (locateButton) {
  locateButton.addEventListener("click", () => {
    if (!("geolocation" in navigator)) {
      status.textContent = "お使いのブラウザは位置情報に対応していません。";
      return;
    }

    locateButton.disabled = true;
    status.textContent = "現在地を取得しています…";

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locateButton.disabled = false;
        updateUserLocation(pos.coords.latitude, pos.coords.longitude, true);
      },
      (err) => {
        locateButton.disabled = false;
        const messages = {
          1: "位置情報の利用が許可されていません。",
          2: "現在地を特定できませんでした。",
          3: "現在地の取得がタイムアウトしました。"
        };
        status.textContent = messages[err.code] || "現在地の取得に失敗しました。";
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 10000
      }
    );
  });
}

// =====================================
// 3. 施設検索（外部検索API利用・ピンに紐づく場所のみヒット）
// =====================================
const EXTERNAL_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
const PIN_MATCH_MAX_DISTANCE_M = 150;

function normalizePlaceName(str = "") {
  return String(str).normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]+/gu, "")
    .trim();
}

// 登録名と各言語の表示名を、画面の言語に関係なく検索する。
function findRegisteredPins(query, targets) {
  const term = normalizePlaceName(query);
  if (!term) return [];
  const exact = [];
  const partial = [];
  for (const target of targets) {
    const names = [target.name, ...(window.KobeMessages?.[target.name] || [])];
    if (target.name === "神戸ポートタワー") names.push("神户港口塔", "神戶港塔");
    const normalized = names.map(normalizePlaceName);
    if (normalized.includes(term)) exact.push(target);
    else if (normalized.some(name => name.includes(term))) partial.push(target);
  }
  return exact.length ? exact : partial;
}

function getAllRegisteredPinTargets(apiSpotsList = []) {
  const targets = [];

  kobeSpots.forEach((spot) => {
    targets.push({
      source: "kobe",
      key: `kobe_${spot.id}_${spot.name}`,
      id: spot.id,
      name: spot.name,
      area: spot.area || "",
      lat: Number(spot.lat),
      lng: Number(spot.lng)
    });
  });

  apiSpotsList.forEach((spot) => {
    targets.push({
      source: "api",
      key: `api_${spot.spot_id}_${spot.name || ""}`,
      id: spot.spot_id,
      name: spot.name || "",
      area: spot.category || "",
      lat: Number(spot.latitude),
      lng: Number(spot.longitude)
    });
  });

  return targets;
}

function matchPinFromExternalResult(extItem, pinTargets) {
  const extNameNorm = normalizePlaceName(extItem.display_name || extItem.name || "");
  const extLat = Number(extItem.lat);
  const extLng = Number(extItem.lon);
  const hasCoords = !Number.isNaN(extLat) && !Number.isNaN(extLng);

  let bestMatch = null;
  let bestDistance = Infinity;

  for (const pin of pinTargets) {
    const pinNameNorm = normalizePlaceName(pin.name);
    const nameMatched =
      pinNameNorm.length > 0 &&
      (extNameNorm.includes(pinNameNorm) || pinNameNorm.includes(extNameNorm));

    const dist = hasCoords
      ? getDistanceMeters(extLat, extLng, pin.lat, pin.lng)
      : Infinity;

    const nearMatched = dist <= PIN_MATCH_MAX_DISTANCE_M;

    if (nameMatched || nearMatched) {
      if (dist < bestDistance) {
        bestDistance = dist;
        bestMatch = pin;
      }
    }
  }

  return bestMatch;
}

async function searchExternalPlaces(queryText) {
  const url = new URL(EXTERNAL_SEARCH_URL);
  url.searchParams.set("q", queryText);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "15");
  url.searchParams.set("accept-language", "ja");
  url.searchParams.set("viewbox", "135.02,34.88,135.35,34.60");
  url.searchParams.set("bounded", "1");

  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json"
    }
  });

  if (!res.ok) {
    throw new Error(`外部検索APIエラー: ${res.status}`);
  }
  return await res.json();
}

function renderApiSpots(spots = [], highlightedKeys = null) {
  markers.clearLayers();
  apiMarkerEntries.length = 0;

  for (const spot of spots) {
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (spotCategory) {
      knownApiCategories.add(spotCategory);
    }
  }
  renderAreaFilterChips();

  const visibleEntries = [];

  for (const spot of spots) {
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (activeAreaFilter !== "all" && spotCategory !== activeAreaFilter) {
      continue;
    }

    const key = `api_${spot.spot_id}_${spot.name || ""}`;
    const spotLatLng = L.latLng(spot.latitude, spot.longitude);
    const isMatched =
      (highlightedKeys instanceof Set && highlightedKeys.has(key)) ||
      (selectedLatLng !== null && isSameSpotLatLng(spotLatLng, selectedLatLng));
    const isAcquired = acquiredSpotIds.has(Number(spot.spot_id));

    let markerOptions;
    if (isAcquired) {
      markerOptions = { icon: getAcquiredBadgeIcon(spot.spot_id, spot.name, isMatched) };
    } else if (isMatched) {
      markerOptions = { icon: defaultPinLargeIcon };
    } else {
      markerOptions = { icon: defaultPinIcon };
    }

    const marker = L.marker([spot.latitude, spot.longitude], markerOptions);
    marker._pinMeta = {
      key,
      spotId: spot.spot_id,
      spotName: spot.name,
      isAcquired
    };

    if (isMatched && typeof marker.setZIndexOffset === "function") {
      marker.setZIndexOffset(1000);
    }

    const allowedRadiusM = Number(spot.allowed_radius_m) || DEFAULT_ALLOWED_RADIUS_M;
    const presetDistanceM = spot.distance_m !== null && spot.distance_m !== undefined
      ? Number(spot.distance_m)
      : null;

    const popupContent = buildSpotPopupElement({
      spotId: spot.spot_id,
      name: spot.name,
      lat: spot.latitude,
      lng: spot.longitude,
      allowedRadiusM,
      presetDistanceM,
      userPos: currentUserPos
    });

    marker.bindPopup(popupContent, {
      maxWidth: 400,
      closeButton: true,
      autoPan: true
    });

    marker.addTo(markers);

    if (!isAcquired && isMatched) {
      requestAnimationFrame(() => forceMarkerDomSize(marker, true));
    }

    const entry = { spot, allowedRadiusM, presetDistanceM, marker, key };
    apiMarkerEntries.push(entry);
    visibleEntries.push(entry);
  }

  return visibleEntries;
}

async function loadPlaces(isSearchSubmit = false) {
  const thisRequest = ++requestNumber;
  // 再描画で閉じてしまうポップアップの復元用に、開いているスポットを控える
  const popupKeyToRestore = openPopupMarkerKey;
  let suppressPopupRestore = suppressNextPopupRestore;
  suppressNextPopupRestore = false;
  const rawKeyword = keyword ? keyword.value.trim() : "";

  const searchQ = rawKeyword
    ? (typeof KobeLanguage !== "undefined" ? KobeLanguage.searchTerm(rawKeyword) : rawKeyword)
    : "";

  // 新しい検索が始まったら、前回の0件メッセージは保持しない
  if (rawKeyword) {
    searchNoResultMessage = null;
  }

  const bounds = map.getBounds();
  const bbox = [
    bounds.getWest(),
    bounds.getSouth(),
    bounds.getEast(),
    bounds.getNorth()
  ].join(",");

  const params = new URLSearchParams({ q: "" });
  if (!rawKeyword && activeAreaFilter === "all") {
    params.append("bbox", bbox);
  }
  if (currentUserPos) {
    params.append("user_lat", currentUserPos.lat);
    params.append("user_lng", currentUserPos.lng);
  }

  if (status) {
    status.textContent = rawKeyword
      ? `「${rawKeyword}」を検索中…`
      : "施設を読み込んでいます…";
  }
  if (searchButton) searchButton.disabled = true;

  let fetchedApiSpots = [];

  try {
    try {
      const response = await fetch(`${API_URL}?${params.toString()}`, { credentials: "include", cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        if (thisRequest !== requestNumber) return;
        fetchedApiSpots = Array.isArray(data.spots) ? data.spots : [];
      }
    } catch (error) {
      if (thisRequest !== requestNumber) return;
      console.error("API取得エラー:", error);
    }

    if (thisRequest !== requestNumber) return;

    // キーワードがある場合：まず登録ピンから照合し、見つからなければ外部検索APIで照合
    if (rawKeyword) {
      if (isSearchSubmit) {
        selectedLatLng = null;
      }

      const pinTargets = getAllRegisteredPinTargets(fetchedApiSpots).filter(
        pin => activeAreaFilter === "all" || pin.area === activeAreaFilter
      );
      const matches = findRegisteredPins(rawKeyword, pinTargets);
      const matchedKeys = new Set(matches.map(pin => pin.key));

      if (!matchedKeys.size) {
        try {
          const externalResults = await searchExternalPlaces(searchQ || rawKeyword);
          if (thisRequest !== requestNumber) return;

          for (const extItem of externalResults) {
            const matchedPin = matchPinFromExternalResult(extItem, pinTargets);
            if (matchedPin) {
              matchedKeys.add(matchedPin.key);
            }
          }
        } catch (extError) {
          if (thisRequest !== requestNumber) return;
          suppressPopupRestore = true;
          console.error("外部検索エラー:", extError);
          renderKobeSpots(new Set());
          renderApiSpots(fetchedApiSpots, new Set());
          if (status) {
            status.textContent = "外部検索の取得に失敗しました。";
          }
          updateNearbySpotsList([], []);
          return;
        }
      }

      renderKobeSpots(matchedKeys);
      renderApiSpots(fetchedApiSpots, matchedKeys);

      const matchedKobeEntries = kobeMarkerEntries.filter(({ spot }) =>
        matchedKeys.has(`kobe_${spot.id}_${spot.name}`)
      );
      const matchedApiEntries = apiMarkerEntries.filter((e) =>
        matchedKeys.has(e.key)
      );
      const allMatchedMarkers = [
        ...matchedKobeEntries.map((e) => e.marker),
        ...matchedApiEntries.map((e) => e.marker)
      ];
      // =====================================
// 検索結果が0件なら通常表示に戻す
// =====================================
if (allMatchedMarkers.length === 0) {

  // 検索結果0件のときはポップアップを復元しない（閉じたままにする）
  suppressPopupRestore = true;

  // 選択中ピンを解除
  selectedLatLng = null;

  // 検索キーワードを解除
  if (keyword) {
    keyword.value = "";
  }

  // 通常のピン表示に戻す
  renderKobeSpots(null);
  renderApiSpots(fetchedApiSpots, null);

  // 現在地があれば現在地を中心に戻す
  // なければ神戸中心部に戻す
  if (currentUserPos) {
    map.setView(
      [currentUserPos.lat, currentUserPos.lng],
      18
    );
  } else {
    map.setView([34.7025, 135.1955], 15);
  }

  // 通常の近くのスポット一覧を再表示
  updateNearbySpotsList(
    kobeMarkerEntries,
    apiMarkerEntries.map(e => e.marker)
  );

  // 通常表示のサイズに戻す
  applyPinSizeToAllMarkers(null);

  // ステータス表示（検索語を含む0件メッセージを保持し、通常表示への
  // 復帰後に再描画されても上書きされずに残るようにする）
  searchNoResultMessage = `「${rawKeyword}」に一致するスポットは見つかりませんでした`;
  if (status) {
    status.textContent = searchNoResultMessage;
  }

  updateChallengeableSpotDock();

  return;
}
      if (isSearchSubmit && allMatchedMarkers.length > 0) {
        const targetMarker = allMatchedMarkers[0];
        selectedLatLng = L.latLng(targetMarker.getLatLng());
        applyPinSizeToAllMarkers(selectedLatLng);

        if (allMatchedMarkers.length === 1) {
          map.setView(selectedLatLng, 16);
          targetMarker.openPopup();
        } else {
          const group = L.featureGroup(allMatchedMarkers);
          map.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 16 });
          targetMarker.openPopup();
        }

        setTimeout(() => applyPinSizeToAllMarkers(selectedLatLng), 120);
        setTimeout(() => applyPinSizeToAllMarkers(selectedLatLng), 450);
      }

      if (thisRequest === requestNumber) {
        if (status) {
          status.textContent =
            allMatchedMarkers.length > 0
              ? `「${rawKeyword}」に${allMatchedMarkers.length}件ヒットしました（登録ピン対象）`
              : "登録されているピンの中に該当する場所はありません。";
        }
        updateNearbySpotsList(
          matchedKobeEntries,
          matchedApiEntries.map((e) => e.marker)
        );
        if (selectedLatLng) {
          applyPinSizeToAllMarkers(selectedLatLng);
        }
      }
      return;
    }

    // キーワードなしの場合：通常表示（selectedLatLng は維持）
    renderKobeSpots(null);
    renderApiSpots(fetchedApiSpots, null);

    // エリア絞り込み直後のみ、絞り込み結果が画面内に入るよう地図を移動する
    // （地図の移動・拡大のたびに呼ばれる通常の再描画では行わない）
    if (pendingAreaFit) {
      pendingAreaFit = false;
      if (activeAreaFilter !== "all") {
        const visibleMarkers = [
          ...kobeMarkerEntries.map((e) => e.marker),
          ...apiMarkerEntries.map((e) => e.marker)
        ];
        if (visibleMarkers.length === 1) {
          map.setView(visibleMarkers[0].getLatLng(), 16);
        } else if (visibleMarkers.length > 1) {
          map.fitBounds(L.featureGroup(visibleMarkers).getBounds(), {
            padding: [50, 50],
            maxZoom: 16
          });
        }
      }
    }

    if (thisRequest === requestNumber) {
      const totalVisible = kobeMarkerEntries.length + apiMarkerEntries.length;
      if (status) {
        status.textContent =
          searchNoResultMessage ??
          (totalVisible > 0 ? `${totalVisible}件の施設を表示中` : "施設が見つかりません。");
      }
      updateNearbySpotsList(
        kobeMarkerEntries,
        apiMarkerEntries.map((e) => e.marker)
      );
       updateChallengeableSpotDock();
      if (selectedLatLng) {
        applyPinSizeToAllMarkers(selectedLatLng);
      }
    }
  } finally {
    if (thisRequest === requestNumber && searchButton) {
      searchButton.disabled = false;
    }
    // 再描画でポップアップが閉じた場合のみ、同じスポットで開き直す
    // （検索で別スポットのポップアップが開いている場合はそちらを優先する）
    // 検索欄が空のときは復元しない（検索クリア後に開き直さないための保険）
    const keywordIsEmpty = !keyword || keyword.value.trim() === "";
    if (
      thisRequest === requestNumber &&
      popupKeyToRestore &&
      !suppressPopupRestore &&
      !keywordIsEmpty &&
      !openPopupMarkerKey
    ) {
      reopenPopupByKey(popupKeyToRestore);
    }
  }
}

const searchFormEl = document.getElementById("search-form");

if (searchFormEl) {
  searchFormEl.addEventListener("submit", (event) => {
    event.preventDefault();

    // 検索前の地図状態を保存
    saveSearchReturnView();

    loadPlaces(true);
  });
}

let moveTimer;
map.on("moveend", () => {
  clearTimeout(moveTimer);
  // A named search already covers all registered pins, independent of map bounds.
  if (keyword && keyword.value.trim()) return;
  moveTimer = setTimeout(() => loadPlaces(false), 350);
});

loadBadgeSqlMap();
renderAreaFilterChips();
loadPlaces(false);
loadAcquiredSpotIds();
initAdminRadiusToggle();

// 別端末（スマホ・PC）でクイズクリア後、この画面へ戻った瞬間に最新バッジへ自動同期
window.addEventListener("pageshow", loadAcquiredSpotIds);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    loadAcquiredSpotIds();
  }
});

document.addEventListener("change", (event) => {
  if (event.target && event.target.matches("[data-language]")) {
    setTimeout(() => {
      renderAreaFilterChips();
      refreshKobeSpotPopups(currentUserPos);
      loadPlaces(false);
    }, 0);
  }
});

// =====================================
// 近くの観光スポット一覧を更新
// =====================================
function updateNearbySpotsList(kobeEntries = [], apiMarkers = []) {
  const listEl = document.getElementById("nearby-list");
  if (!listEl) return;

  const hasUserPos = Boolean(currentUserPos);
  const baseLatLng = hasUserPos
    ? L.latLng(currentUserPos.lat, currentUserPos.lng)
    : map.getCenter();

  // 距離の基準を文言で明示する（Issue #147 A案）
  // GPS取得時: 現在地が基準。未取得時: 地図の中心が基準であり、現在地ではない。
  const noteEl = document.getElementById("nearby-list-note");
  if (noteEl) {
    noteEl.textContent = hasUserPos
      ? "現在地から近い順"
      : "地図の中心から近い順";
  }

  const items = [];

  // 神戸登録スポット
  kobeEntries.forEach(({ spot, marker }) => {
    const dist = baseLatLng.distanceTo([spot.lat, spot.lng]);

    items.push({
      name: spot.name,
      distance: dist,
      marker
    });
  });

  // API登録スポット
  apiMarkers.forEach((marker) => {
    const latLng = marker.getLatLng();
    const dist = baseLatLng.distanceTo(latLng);

    const popupEl = marker.getPopup()?.getContent();
    const titleText =
      popupEl?.querySelector?.(".tourism-title")?.textContent ||
      "観光スポット";

    items.push({
      name: titleText,
      distance: dist,
      marker
    });
  });

  // 距離が近い順
  items.sort((a, b) => a.distance - b.distance);

  // 最大10件
  const topItems = items.slice(0, 10);

  listEl.innerHTML = "";

  if (topItems.length === 0) {
    listEl.innerHTML =
      `<li class="py-2 text-slate-400 text-center">該当する観光地がありません</li>`;
    return;
  }

  topItems.forEach((item) => {
    const li = document.createElement("li");

    li.className =
      "py-1.5 px-1 flex items-center justify-between hover:bg-slate-50 active:bg-blue-50 cursor-pointer rounded transition-colors";

    const distText = item.distance >= 1000
      ? `${(item.distance / 1000).toFixed(1)}km`
      : `${Math.round(item.distance)}m`;

    const liName = document.createElement("span");
    liName.className = "font-medium text-slate-800 truncate pr-2";
    liName.textContent = localizeSpotName(item.name);

    const liDist = document.createElement("span");
    liDist.className =
      "text-[11px] font-semibold text-blue-600 shrink-0";
    liDist.textContent = distText;

    li.appendChild(liName);
    li.appendChild(liDist);

    li.addEventListener("click", () => {
      const targetLatLng = L.latLng(item.marker.getLatLng());

      selectedLatLng = targetLatLng;

      applyPinSizeToAllMarkers(targetLatLng);
      map.setView(targetLatLng, 17);
      item.marker.openPopup();

      setTimeout(
        () => applyPinSizeToAllMarkers(targetLatLng),
        120
      );

      setTimeout(
        () => applyPinSizeToAllMarkers(targetLatLng),
        450
      );
    });

    listEl.appendChild(li);
  });
}

// =====================================
// 現在地周辺：クイズ挑戦可能スポット表示
// =====================================
function updateChallengeableSpotDock() {
    const dock = document.getElementById("challengeable-spot-dock");
    if (!dock) return;

    if (!currentUserPos) {
        dock.style.display = "none";
        return;
    }

    const allEntries = [
        ...(kobeMarkerEntries || []),
        ...(apiMarkerEntries || [])
    ];

    const spots = [];

    allEntries.forEach(entry => {
        const marker = entry.marker;
        if (!marker || !marker.getLatLng) return;

        const position = marker.getLatLng();

        const distance = getDistanceMeters(
            currentUserPos.lat,
            currentUserPos.lng,
            position.lat,
            position.lng
        );

        const allowedRadius = isRadius50mEnabled
            ? 50
            : DEFAULT_ALLOWED_RADIUS_M;

        if (distance <= allowedRadius) {
            spots.push({ entry, distance });
        }
    });

    spots.sort((a, b) => a.distance - b.distance);

    const visibleSpots = spots.slice(0, 5);

    if (visibleSpots.length === 0) {
        dock.style.display = "none";
        return;
    }

    let currentHeight = Number(
        localStorage.getItem("challengeableSpotDockHeight")
    ) || 180;

    dock.style.cssText = `
        position: fixed;
        left: 50%;
        bottom: 105px;
        transform: translateX(-50%);
        width: min(360px, calc(100% - 24px));
        height: ${currentHeight}px;
        max-height: 60vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-sizing: border-box;
        z-index: 1000;
        background: white;
        border-radius: 12px;
        box-shadow: 0 3px 12px rgba(0,0,0,0.2);
        padding: 10px;
    `;

    dock.innerHTML = "";

    // 上端のサイズ変更エリア
    const resizeArea = document.createElement("div");

    resizeArea.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 8px;
        cursor: ns-resize;
        z-index: 10;
    `;

    let startY = 0;
    let startHeight = 0;

    resizeArea.addEventListener("pointerdown", (event) => {
        startY = event.clientY;
        startHeight = dock.offsetHeight;

        resizeArea.setPointerCapture(event.pointerId);
        event.preventDefault();
    });

    resizeArea.addEventListener("pointermove", (event) => {
        if (!resizeArea.hasPointerCapture(event.pointerId)) return;

        const difference = startY - event.clientY;

        const newHeight = Math.max(
            120,
            Math.min(
                Math.round(window.innerHeight * 0.6),
                startHeight + difference
            )
        );

        dock.style.height = `${newHeight}px`;

        localStorage.setItem(
            "challengeableSpotDockHeight",
            String(newHeight)
        );
    });

    dock.appendChild(resizeArea);

    // 件数見出し（固定）
    const heading = document.createElement("div");

    heading.textContent =
        `クイズに参加できるスポット（${spots.length}件）`;

    heading.style.cssText = `
        font-weight: bold;
        font-size: 13px;
        padding-bottom: 8px;
        flex-shrink: 0;
    `;

    dock.appendChild(heading);

    // 施設一覧だけスクロール
   // 施設一覧だけスクロール
const list = document.createElement("div");

list.style.cssText = `
    flex: 1 1 auto;
    height: 0;
    min-height: 0;
    overflow-y: scroll;
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
    touch-action: pan-y;
    pointer-events: auto;
`;

// Leaflet地図へのイベント伝播を防止
L.DomEvent.disableScrollPropagation(list);
L.DomEvent.disableClickPropagation(list);

// マウスホイール操作
list.addEventListener("wheel", (event) => {
    event.stopPropagation();
}, { passive: true });

// スマホのタッチ操作
list.addEventListener("touchstart", (event) => {
    event.stopPropagation();
}, { passive: true });

list.addEventListener("touchmove", (event) => {
    event.stopPropagation();
}, { passive: true });
    visibleSpots.forEach(({ entry, distance }) => {
        const item = document.createElement("div");

        item.style.cssText = `
            padding: 8px;
            margin-bottom: 6px;
            border-radius: 8px;
            background: #f3f4f6;
            cursor: pointer;
            font-size: 13px;
        `;

        item.innerHTML = `
            <div style="font-weight:bold;">
              ${localizeSpotName(entry.spot.name)}
            </div>
            <div style="font-size:11px;color:#666;">
                約${Math.round(distance)}m
            </div>
        `;

        item.addEventListener("click", () => {
            const marker = entry.marker;

            if (marker && marker.getLatLng) {
                map.setView(marker.getLatLng(), 17);
                marker.openPopup();
            }
        });

        list.appendChild(item);
    });

    dock.appendChild(list);

    // 件数が少なく内容が収まる場合は、内容の高さに合わせて縮めて下部の余白を残さない
    // （高さは保存値か既定180pxで固定されるため、そのままだと余った分が空白になる）
    const itemsHeight = Array.from(list.children).reduce(
        (sum, el) => sum + el.offsetHeight + 6,
        0
    );
    const contentHeight = 20 + heading.offsetHeight + itemsHeight;
    if (contentHeight < currentHeight) {
        dock.style.height = `${contentHeight}px`;
    }
}

// =====================================
// 検索ボックスだけ表示する 表示/非表示 切り替え
// =====================================
(function initSearchCardToggle() {

  const formEl = document.getElementById("search-form");
  if (!formEl) return;

  const cardEl =
    formEl.closest(".search-card, .search-panel, [data-search-card]") ||
    formEl.parentElement;

  if (!cardEl) return;

  if (getComputedStyle(cardEl).position === "static") {
    cardEl.style.position = "relative";
  }

  const collapsibleTargets = Array.from(cardEl.children).filter(
    (el) =>
      el !== formEl &&
      !el.classList.contains("card-collapse-toggle-btn")
  );

  const toggleBtn = document.createElement("button");

  toggleBtn.type = "button";
  toggleBtn.className = "card-collapse-toggle-btn";

  toggleBtn.style.cssText = [
    "margin-top: 8px",
    "padding: 4px 10px",
    "font-size: 11px",
    "font-weight: 700",
    "border-radius: 9999px",
    "border: 1px solid #cbd5e1",
    "background: #f8fafc",
    "color: #334155",
    "cursor: pointer",
    "display: inline-flex",
    "align-items: center",
    "gap: 4px"
  ].join(";");

  const STORAGE_KEY = "kobeMapSearchOnlyMode";

  let isSearchOnly = true;

  // =====================================
  // 検索欄が空になったとき
  // =====================================
 
if (keyword) {
  keyword.addEventListener("input", () => {

    if (keyword.value.trim() === "") {

      // ① 選択中のピンを解除
      selectedLatLng = null;

      // ② 開いているポップアップを閉じる
      //    closePopup() の副作用（popupclose イベントで追跡キーが消えること）だけに頼らず、
      //    追跡キーを明示的に消し、次の loadPlaces で復元が走らないようにする
      suppressNextPopupRestore = true;
      openPopupMarkerKey = null;
      map.closePopup();

      // ③ すべてのピンを通常サイズに戻す
      applyPinSizeToAllMarkers(null);

      // ④ 検索前の地図位置に戻す
      if (typeof restoreSearchReturnView === "function") {
        restoreSearchReturnView();
      }

      // ⑤ 検索結果を解除して通常のピンを再読み込み
      loadPlaces(false);

      // ⑥ 挑戦可能スポット一覧も更新
      updateChallengeableSpotDock();

    }
  });
}


  // =====================================
  // 一覧表示・非表示
  // =====================================
  function applySearchOnlyState() {

    formEl.style.display = "";

    collapsibleTargets.forEach((el) => {

      if (isSearchOnly) {

        if (el.dataset.prevDisplay === undefined) {
          el.dataset.prevDisplay = el.style.display || "";
        }

        el.style.display = "none";

      } else {

        el.style.display = el.dataset.prevDisplay ?? "";

      }

    });

    toggleBtn.textContent = isSearchOnly
      ? "一覧を表示"
      : "一覧を非表示";

    localStorage.setItem(
      STORAGE_KEY,
      String(isSearchOnly)
    );

    if (typeof map !== "undefined") {
      setTimeout(() => map.invalidateSize(), 150);
    }

  }

  // =====================================
  // ボタン操作
  // =====================================
  toggleBtn.addEventListener("click", () => {

    isSearchOnly = !isSearchOnly;

    applySearchOnlyState();

  });

  cardEl.appendChild(toggleBtn);

  applySearchOnlyState();

})();