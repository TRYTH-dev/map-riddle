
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
      refreshSpotPopups(currentUserPos);
      updateChallengeableSpotDock();
      loadPlaces(false);

      checkbox.addEventListener("change", () => {
        const enabled = checkbox.checked;
        isRadius50mEnabled = enabled;
        localStorage.setItem("admin_radius_50m", String(enabled));
        updateRadiusStatusLabel(enabled);
        syncRadiusCircleVisibility(enabled);

        refreshSpotPopups(currentUserPos);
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

  // 位置情報が未許可のときは、許可手順（ブラウザ別）と再取得ボタンを案内する（Issue #200）
  if (isRadius50mEnabled && distanceM === null && gpsPermissionDenied) {
    popupContent.appendChild(buildLocationGuideElement(false));
  }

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
// 1-2. DB由来スポットデータの管理 & ピン描画
// =====================================
let allSpots = [];
let activeAreaFilter = "all";
// エリア絞り込みを切り替えた直後の loadPlaces でだけ、結果が画面内に入るよう地図を合わせる
let pendingAreaFit = false;
const knownApiCategories = new Set();

function getAreaFilterOptions() {
  const seen = new Set();
  const options = [];
  allSpots.forEach((s) => {
    const cat = typeof s.category === "string" ? s.category.trim() : "";
    if (cat && !seen.has(cat)) {
      seen.add(cat);
      options.push(cat);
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
      cancelInitialView();
      // 絞り込みが変わったら前回の検索0件メッセージは保持しない（Issue #198）
      searchNoResultMessage = null;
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
  const allMarkers = spotMarkerEntries.map((e) => e.marker);

  allMarkers.forEach((m) => {
    const meta = m._pinMeta || {};
    const shouldBeLarge = Boolean(targetLatLng && isSameSpotLatLng(m.getLatLng(), targetLatLng));

    if (meta.isAcquired) {
      m.setIcon(getAcquiredBadgeIcon(meta.spotId, meta.spotName, shouldBeLarge, meta.badgeImagePath || ""));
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
const badgeImageMap = {}; // { "1": "assets/badges/spot_01.png", ... } (APIから取得)
const badgeIconCache = new Map();

function resolveBadgeImageUrl(spotId, badgeImagePath = "") {
  if (badgeImagePath && String(badgeImagePath).trim() !== "") {
    return String(badgeImagePath).trim();
  }
  const numId = Number(spotId);
  const key = String(numId);
  if (badgeImageMap[key]) {
    return badgeImageMap[key];
  }
  const paddedId = String(numId).padStart(2, "0");
  return `assets/badges/spot_${paddedId}.png`;
}

function getAcquiredBadgeIcon(spotId, spotName = "", isHighlighted = false, badgeImagePath = "") {
  const imgUrl = resolveBadgeImageUrl(spotId, badgeImagePath);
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

function refreshSpotPopups(userPos = null) {
  spotMarkerEntries.forEach(({ spot, allowedRadiusM, presetDistanceM, marker }) => {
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

// =====================================
// 2. PHP API設定 & 現在地（GPS）追跡
// =====================================
const API_URL = "api/spots.php";
const markers = typeof L.markerClusterGroup === "function"
  ? L.markerClusterGroup({
      maxClusterRadius: 60,
      disableClusteringAtZoom: 16,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false
    }).addTo(map)
  : L.layerGroup().addTo(map);
map.on("dragstart", cancelInitialView);
map.on("zoomstart", cancelInitialView);
if (typeof markers.on === "function") {
  markers.on("clusterclick", cancelInitialView);
}
const spotMarkerEntries = [];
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
  cancelInitialView();
  const src = e.popup && e.popup._source;
  openPopupMarkerKey = src && src._pinMeta ? src._pinMeta.key : null;
});
map.on("popupclose", () => {
  openPopupMarkerKey = null;
});

function openSpotMarkerPopup(marker, onShown = null) {
  if (!marker) return;
  const openAfterShown = () => {
    if (!markers.hasLayer(marker)) return;
    if (typeof onShown === "function") {
      onShown(marker);
    }
    marker.openPopup();
  };
  if (typeof markers.zoomToShowLayer === "function" && markers.hasLayer(marker)) {
    markers.zoomToShowLayer(marker, openAfterShown);
  } else {
    openAfterShown();
  }
}

function reopenPopupByKey(key) {
  if (!key) return;
  const found = spotMarkerEntries.find((e) => e.key === key);
  if (found) {
    openSpotMarkerPopup(found.marker);
  }
}

const status = document.getElementById("status");
const locateError = document.getElementById("locate-error");
const keyword = document.getElementById("keyword");
const searchButton = document.getElementById("search-button");

// 検索ボタンの有効・無効は「入力が空かどうか」だけで一貫して決める（Issue #201）
// 初期表示・入力・検索完了・クリアなど全ての状態遷移でこの関数を通す
function updateSearchButtonState() {
  if (!searchButton) return;
  const hasKeyword = Boolean(keyword && keyword.value.trim() !== "");
  searchButton.disabled = !hasKeyword;
}
if (keyword) {
  keyword.addEventListener("input", updateSearchButtonState);
}
updateSearchButtonState();
const locateButton = document.getElementById("locate-button");

let currentUserPos = null;
let gpsStatusMessage = null;
let gpsPermissionDenied = false;
let userMarker = null;
let userRangeCircle = null;
let firstGpsFix = true;

const INITIAL_USER_ZOOM = 15;
const INITIAL_FALLBACK_MAX_ZOOM = 8;
const INITIAL_GEO_WAIT_MS = 3000;

let initialViewApplied = false;
let initialViewCancelledByUser = false;
let initialSpotsLoaded = false;
let initialGeoResolved = !("geolocation" in navigator);
let initialGeoTimerId = null;

function clearInitialGeoTimer() {
  if (initialGeoTimerId !== null) {
    clearTimeout(initialGeoTimerId);
    initialGeoTimerId = null;
  }
}

function cancelInitialView() {
  if (initialViewApplied) return;
  initialViewCancelledByUser = true;
  initialViewApplied = true;
  clearInitialGeoTimer();
}

function fitBoundsToAllSpots(spots = allSpots) {
  const latLngs = (spots || [])
    .map((s) => [Number(s.latitude), Number(s.longitude)])
    .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
  if (latLngs.length === 0) return false;
  const bounds = L.latLngBounds(latLngs);
  if (!bounds.isValid()) return false;
  map.fitBounds(bounds, {
    padding: [40, 40],
    maxZoom: INITIAL_FALLBACK_MAX_ZOOM
  });
  return true;
}

function applyInitialView() {
  if (initialViewApplied || initialViewCancelledByUser) return false;
  if (!initialSpotsLoaded) return false;

  // 1. 検索・クイズからの復帰ビュー（searchReturnView）が成立する場合は最優先
  if (searchReturnView !== null) {
    initialViewApplied = true;
    clearInitialGeoTimer();
    if (!keyword || keyword.value.trim() === "") {
      restoreSearchReturnView();
    }
    return true;
  }

  // 2. 現在地（デバッグ位置モック含む）が取得できている場合は現在地中心（zoom 15）
  if (currentUserPos) {
    initialViewApplied = true;
    clearInitialGeoTimer();
    map.setView([currentUserPos.lat, currentUserPos.lng], INITIAL_USER_ZOOM);
    updateNearbySpotsList(spotMarkerEntries);
    return true;
  }

  // 現在地取得待ち中（タイムアウト前・エラー未確定）なら待機
  if (!initialGeoResolved) {
    return false;
  }

  // 3. 現在地が取れない／拒否／3秒タイムアウト時は全スポットの全国俯瞰
  initialViewApplied = true;
  clearInitialGeoTimer();
  if (fitBoundsToAllSpots(allSpots)) {
    updateNearbySpotsList(spotMarkerEntries);
  }
  return true;
}

function updateUserLocation(lat, lng, centerMap = false) {
  currentUserPos = { lat, lng };
  hideLocateError();
  gpsStatusMessage = null;
  gpsPermissionDenied = false;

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

  initialGeoResolved = true;
  clearInitialGeoTimer();

  if (centerMap) {
    cancelInitialView();
    firstGpsFix = false;
    map.setView([lat, lng], 18);
    loadPlaces(false);
  } else if (firstGpsFix) {
    firstGpsFix = false;
    applyInitialView();
  }
  refreshSpotPopups(currentUserPos);
  updateNearbySpotsList(spotMarkerEntries);
  updateChallengeableSpotDock();
}

if ("geolocation" in navigator) {
  initialGeoTimerId = setTimeout(() => {
    initialGeoTimerId = null;
    initialGeoResolved = true;
    applyInitialView();
  }, INITIAL_GEO_WAIT_MS);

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
      gpsPermissionDenied = err.code === 1;
      if (!currentUserPos) {
        // 開いているポップアップ内の表示を「取得中…」から失敗案内へ切り替える
        refreshSpotPopups(null);
        initialGeoResolved = true;
        clearInitialGeoTimer();
        applyInitialView();
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 10000
    }
  );
}

// 位置情報が許可されていない場合の案内（Issue #200）
// 許可手順はブラウザ・端末ごとに異なるため、利用中のブラウザに合った手順を返す
function getLocationPermissionSteps() {
  const ua = navigator.userAgent || "";
  if (/Line\/|FBAN|FBAV|Instagram/.test(ua)) {
    return "アプリ内ブラウザでは位置情報を許可できない場合があります。メニューから「ブラウザで開く」を選んで通常のブラウザで開き直し、そこで位置情報を許可してください。";
  }
  if (/iPhone|iPad|iPod/.test(ua)) {
    return "Safariの場合：アドレスバーの左端にあるアイコン（「ぁあ」や鍵マーク）をタップ→「Webサイトの設定」→「位置情報」を「許可」に変更してください。あわせて「設定」アプリ→「プライバシーとセキュリティ」→「位置情報サービス」で、使っているブラウザが許可されているか確認してください。";
  }
  if (/Android/.test(ua)) {
    return "Chromeの場合：アドレスバーの左端にあるアイコンをタップ→「権限」→「位置情報」を「許可」に変更してください。";
  }
  if (/Firefox\//.test(ua)) {
    return "Firefoxの場合：アドレスバーの鍵アイコン→「このサイトの権限」→「位置情報の取得」を「許可」に変更してください。";
  }
  if (/Edg\//.test(ua)) {
    return "Edgeの場合：アドレスバーの鍵アイコン→「このサイトのアクセス許可」→「位置情報」を「許可」に変更してください。";
  }
  return "Chromeの場合：アドレスバーの左端にある鍵アイコン→「サイトの設定」→「位置情報」を「許可」に変更してください。";
}

function buildLocationGuideElement(centerMapOnRetry) {
  const guide = document.createElement("div");
  guide.style.fontSize = "12px";
  guide.style.margin = "0 0 8px";
  guide.style.padding = "8px";
  guide.style.background = "#f8fafc";
  guide.style.border = "1px solid #e2e8f0";
  guide.style.borderRadius = "6px";
  guide.style.color = "#334155";
  guide.style.textAlign = "left";

  const steps = document.createElement("div");
  steps.textContent = `位置情報の許可手順：${getLocationPermissionSteps()}`;
  guide.appendChild(steps);

  const note = document.createElement("div");
  note.style.marginTop = "4px";
  note.textContent = "許可を変更したら「現在地を再取得」を押してください（変更していない場合は再度失敗します）。";
  guide.appendChild(note);

  const retryButton = document.createElement("button");
  retryButton.type = "button";
  retryButton.style.width = "100%";
  retryButton.style.marginTop = "6px";
  retryButton.style.padding = "6px 10px";
  retryButton.style.borderRadius = "6px";
  retryButton.style.border = "1px solid #2563eb";
  retryButton.style.background = "#ffffff";
  retryButton.style.color = "#2563eb";
  retryButton.style.fontWeight = "bold";
  retryButton.style.cursor = "pointer";
  retryButton.textContent = "現在地を再取得";
  retryButton.addEventListener("click", (event) => {
    event.stopPropagation();
    requestCurrentLocation(centerMapOnRetry);
  });
  guide.appendChild(retryButton);

  return guide;
}

function hideLocateError() {
  if (!locateError) return;
  locateError.style.display = "none";
  locateError.textContent = "";
}

// 現在地エラーを専用バナーで表示する（Issue #222）
// #status は一覧パネル内（既定は「検索のみ表示」で非表示）にあるうえ、
// loadPlaces 等の表示更新で textContent が上書きされるため、現在地ボタン
// 押下経路では案内が視認できない。パネル状態や他更新に影響されない
// 独立要素（#locate-error）に表示し、成功するまで残す。
function showLocateError(err) {
  const messages = {
    1: "位置情報の利用が許可されていません。",
    2: "現在地を特定できませんでした。",
    3: "現在地の取得がタイムアウトしました。"
  };
  const message = messages[err.code] || "現在地の取得に失敗しました。";
  if (status) {
    status.textContent = message;
    if (err.code === 1) {
      // 未許可のときは、ステータス欄にも許可手順と再取得ボタンを出す（Issue #200）
      status.appendChild(buildLocationGuideElement(true));
    }
  }
  if (!locateError) return;
  locateError.textContent = "";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "locate-error-close";
  closeButton.setAttribute("aria-label", "案内を閉じる");
  closeButton.textContent = "×";
  closeButton.addEventListener("click", hideLocateError);
  locateError.appendChild(closeButton);

  const title = document.createElement("div");
  title.className = "locate-error-title";
  title.textContent = message;
  locateError.appendChild(title);

  if (err.code === 1) {
    locateError.appendChild(buildLocationGuideElement(true));
  } else if (err.code === 2 || err.code === 3) {
    const hint = document.createElement("div");
    hint.style.fontSize = "12px";
    hint.textContent = "電波の届く場所で、もう一度「現在地」ボタンを押してください。";
    locateError.appendChild(hint);
  }
  locateError.style.display = "block";
}

function requestCurrentLocation(centerMap = true) {
  if (!("geolocation" in navigator)) {
    if (status) status.textContent = "お使いのブラウザは位置情報に対応していません。";
    showLocateError({ code: 0 });
    if (locateError) {
      const title = locateError.querySelector(".locate-error-title");
      if (title) title.textContent = "お使いのブラウザは位置情報に対応していません。";
    }
    return;
  }

  hideLocateError();
  if (locateButton) locateButton.disabled = true;
  if (status) status.textContent = "現在地を取得しています…";

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (locateButton) locateButton.disabled = false;
      updateUserLocation(pos.coords.latitude, pos.coords.longitude, centerMap);
    },
    (err) => {
      if (locateButton) locateButton.disabled = false;
      gpsPermissionDenied = err.code === 1;
      showLocateError(err);
      // 開いているポップアップ内の案内も最新の状態にそろえる
      refreshSpotPopups(currentUserPos);
    },
    {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10000
    }
  );
}

if (locateButton) {
  locateButton.addEventListener("click", () => {
    cancelInitialView();
    requestCurrentLocation(true);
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

// 登録名と各言語の表示名・都道府県・市区町村・タグを、画面の言語に関係なく検索する。
function findRegisteredPins(query, targets) {
  const term = normalizePlaceName(query);
  if (!term) return [];
  const exact = [];
  const partial = [];
  const tokens = String(query || "")
    .trim()
    .split(/\s+/)
    .map(normalizePlaceName)
    .filter(Boolean);

  for (const target of targets) {
    const names = [target.name, ...(window.KobeMessages?.[target.name] || [])];
    if (target.name === "神戸ポートタワー") names.push("神户港口塔", "神戶港塔");
    const normalizedNames = names.map(normalizePlaceName).filter(Boolean);

    const geoAndTagFields = [
      target.prefecture,
      target.city,
      `${target.prefecture || ""}${target.city || ""}`,
      target.tags,
      ...String(target.tags || "").split(/\s+/)
    ]
      .map(normalizePlaceName)
      .filter(Boolean);

    if (normalizedNames.includes(term)) {
      exact.push(target);
      continue;
    }

    const allHaystacks = [...normalizedNames, ...geoAndTagFields];
    if (allHaystacks.some((val) => val.includes(term))) {
      partial.push(target);
    } else if (
      tokens.length > 1 &&
      tokens.every((tok) => allHaystacks.some((val) => val.includes(tok)))
    ) {
      partial.push(target);
    }
  }
  return exact.length ? exact : partial;
}

function getAllRegisteredPinTargets(spotsList = []) {
  return spotsList.map((spot) => ({
    key: `spot_${spot.spot_id}`,
    id: spot.spot_id,
    name: spot.name || "",
    area: typeof spot.category === "string" ? spot.category.trim() : "",
    prefecture: spot.prefecture || "",
    city: spot.city || "",
    tags: spot.tags || "",
    lat: Number(spot.latitude),
    lng: Number(spot.longitude)
  }));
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

function renderSpots(spots = [], highlightedKeys = null) {
  markers.clearLayers();
  spotMarkerEntries.length = 0;

  for (const spot of spots) {
    const spotIdNum = Number(spot.spot_id);
    if (spotIdNum > 0 && typeof spot.badge_image_path === "string" && spot.badge_image_path.trim() !== "") {
      badgeImageMap[String(spotIdNum)] = spot.badge_image_path.trim();
    }
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (spotCategory) {
      knownApiCategories.add(spotCategory);
    }
  }
  renderAreaFilterChips();

  const visibleEntries = [];
  const newMarkers = [];

  for (const spot of spots) {
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (activeAreaFilter !== "all" && spotCategory !== activeAreaFilter) {
      continue;
    }

    const key = `spot_${spot.spot_id}`;
    const spotLatLng = L.latLng(spot.latitude, spot.longitude);
    const isMatched =
      (highlightedKeys instanceof Set && highlightedKeys.has(key)) ||
      (selectedLatLng !== null && isSameSpotLatLng(spotLatLng, selectedLatLng));
    const isAcquired = acquiredSpotIds.has(Number(spot.spot_id));
    const badgeImagePath = typeof spot.badge_image_path === "string" ? spot.badge_image_path.trim() : "";

    let markerOptions;
    if (isAcquired) {
      markerOptions = { icon: getAcquiredBadgeIcon(spot.spot_id, spot.name, isMatched, badgeImagePath) };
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
      badgeName: spot.badge_name || "",
      badgeImagePath,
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

    newMarkers.push(marker);

    if (!isAcquired && isMatched) {
      requestAnimationFrame(() => forceMarkerDomSize(marker, true));
    }

    const entry = { spot, allowedRadiusM, presetDistanceM, marker, key };
    spotMarkerEntries.push(entry);
    visibleEntries.push(entry);
  }

  if (typeof markers.addLayers === "function") {
    markers.addLayers(newMarkers);
  } else {
    newMarkers.forEach((m) => m.addTo(markers));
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

  const params = new URLSearchParams({ q: "" });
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

  let fetchedApiSpots = null;

  try {
    try {
      const response = await fetch(`${API_URL}?${params.toString()}`, { credentials: "include", cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        if (thisRequest !== requestNumber) return;
        if (Array.isArray(data.spots)) {
          fetchedApiSpots = data.spots;
          allSpots = data.spots;
        }
      }
    } catch (error) {
      if (thisRequest !== requestNumber) return;
      console.error("API取得エラー:", error);
    }

    if (thisRequest !== requestNumber) return;

    const activeSpots = fetchedApiSpots !== null ? fetchedApiSpots : allSpots;

    // キーワードがある場合：まず登録ピンから照合し、見つからなければ外部検索APIで照合
    if (rawKeyword) {
      if (isSearchSubmit) {
        selectedLatLng = null;
      }

      const pinTargets = getAllRegisteredPinTargets(activeSpots).filter(
        pin => activeAreaFilter === "all" || pin.area === activeAreaFilter
      );
      let matches = findRegisteredPins(rawKeyword, pinTargets);
      if (!matches.length && searchQ && searchQ !== rawKeyword) {
        matches = findRegisteredPins(searchQ, pinTargets);
      }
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
          renderSpots(activeSpots, new Set());
          if (status) {
            status.textContent = "外部検索の取得に失敗しました。";
          }
          updateNearbySpotsList([]);
          return;
        }
      }

      renderSpots(activeSpots, matchedKeys);

      const matchedEntries = spotMarkerEntries.filter((e) =>
        matchedKeys.has(e.key)
      );
      const allMatchedMarkers = matchedEntries.map((e) => e.marker);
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
  renderSpots(activeSpots, null);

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
  updateNearbySpotsList(spotMarkerEntries);

  // 通常表示のサイズに戻す
  applyPinSizeToAllMarkers(null);

  // ステータス表示（検索語を含む0件メッセージを保持し、通常表示への
  // 復帰後に再描画されても上書きされずに残るようにする）
  searchNoResultMessage = `「${rawKeyword}」に一致するスポットは見つかりませんでした`;
  if (status) {
    status.textContent = searchNoResultMessage;
  }
  // #status は一覧パネル内にあるため、パネルが閉じていると0件メッセージが
  // 見えない。0件時はパネルを開いて結果なしを画面上で分かるようにする（Issue #198）
  if (typeof window.setSearchListPanelOpen === "function") {
    window.setSearchListPanelOpen(true);
  }

  updateChallengeableSpotDock();

  return;
}
      if (isSearchSubmit && allMatchedMarkers.length > 0) {
        const targetMarker = allMatchedMarkers[0];
        selectedLatLng = L.latLng(targetMarker.getLatLng());

        if (allMatchedMarkers.length === 1) {
          map.setView(selectedLatLng, 16, { animate: false });
          openSpotMarkerPopup(targetMarker, () => applyPinSizeToAllMarkers(selectedLatLng));
        } else {
          const group = L.featureGroup(allMatchedMarkers);
          map.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 16, animate: false });
          openSpotMarkerPopup(targetMarker, () => applyPinSizeToAllMarkers(selectedLatLng));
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
        updateNearbySpotsList(matchedEntries);
        if (selectedLatLng) {
          applyPinSizeToAllMarkers(selectedLatLng);
        }
      }
      return;
    }

    // キーワードなしの場合：通常表示（selectedLatLng は維持）
    renderSpots(activeSpots, null);

    // エリア絞り込み直後のみ、絞り込み結果が画面内に入るよう地図を移動する
    // （地図の移動・拡大のたびに呼ばれる通常の再描画では行わない）
    if (pendingAreaFit) {
      pendingAreaFit = false;
      if (activeAreaFilter !== "all") {
        const visibleMarkers = spotMarkerEntries.map((e) => e.marker);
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
      if (!initialSpotsLoaded) {
        initialSpotsLoaded = true;
        applyInitialView();
      }
      const totalVisible = spotMarkerEntries.length;
      if (status) {
        status.textContent =
          searchNoResultMessage ??
          (totalVisible > 0 ? `${totalVisible}件の施設を表示中` : "施設が見つかりません。");
      }
      updateNearbySpotsList(spotMarkerEntries);
      updateChallengeableSpotDock();
      if (selectedLatLng) {
        applyPinSizeToAllMarkers(selectedLatLng);
      }
    }
  } finally {
    if (thisRequest === requestNumber) {
      // 検索完了時も一律に有効化せず、入力の有無で状態をそろえる（Issue #201）
      updateSearchButtonState();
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
    cancelInitialView();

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
      refreshSpotPopups(currentUserPos);
      loadPlaces(false);
    }, 0);
  }
});

// =====================================
// 近くの観光スポット一覧を更新
// =====================================
function updateNearbySpotsList(entries = []) {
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

  entries.forEach(({ spot, marker }) => {
    const dist = baseLatLng.distanceTo([spot.latitude, spot.longitude]);

    items.push({
      name: spot.name || "観光スポット",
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
      cancelInitialView();
      // 一覧パネルがポップアップに重なって隠れないよう、先にパネルを閉じる（Issue #199）
      if (typeof window.setSearchListPanelOpen === "function") {
        window.setSearchListPanelOpen(false);
      }
      const targetLatLng = L.latLng(item.marker.getLatLng());

      selectedLatLng = targetLatLng;

      map.setView(targetLatLng, 17, { animate: false });
      openSpotMarkerPopup(item.marker, () => {
        applyPinSizeToAllMarkers(targetLatLng);
      });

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

    const allEntries = spotMarkerEntries || [];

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
            cancelInitialView();
            const marker = entry.marker;

            if (marker && marker.getLatLng) {
                map.setView(marker.getLatLng(), 17, { animate: false });
                openSpotMarkerPopup(marker);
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

    // 「一覧を非表示」は一覧だけを閉じ、開いている詳細ポップアップは残す（Issue #199）
    const popupKeyBeforeToggle = openPopupMarkerKey;

    isSearchOnly = !isSearchOnly;

    applySearchOnlyState();

    if (popupKeyBeforeToggle && !openPopupMarkerKey) {
      setTimeout(() => reopenPopupByKey(popupKeyBeforeToggle), 250);
    }

  });

  cardEl.appendChild(toggleBtn);

  // 他の処理（検索0件時・一覧アイテム選択時）からパネルの開閉を制御するための公開関数
  window.setSearchListPanelOpen = (open) => {
    const nextIsSearchOnly = !open;
    if (isSearchOnly === nextIsSearchOnly) return;
    isSearchOnly = nextIsSearchOnly;
    applySearchOnlyState();
  };

  applySearchOnlyState();

})();

// =====================================
// 追加機能：ヘッダー右端 2D / 3D マップ切替
// 既存コードは変更せず、このコードを末尾に追記
// =====================================
(function initMap3DToggle() {

  const mapElement = document.getElementById("map");
  const headerControls = document.getElementById("top-header-controls");

  if (!mapElement || !headerControls) {
    console.warn("3Dマップ：必要なHTML要素が見つかりません。");
    return;
  }

  if (document.getElementById("map-3d-toggle")) return;

  let map3D = null;
  let is3D = false;
  let loading = false;

  // ---------------------------------
  // CSS読み込み
  // ---------------------------------
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.css";
  document.head.appendChild(css);

  // ---------------------------------
  // 切替ボタン
  // ---------------------------------
  const toggleButton = document.createElement("button");

  toggleButton.id = "map-3d-toggle";
  toggleButton.type = "button";
  toggleButton.textContent = "3D";
  toggleButton.title = "2D / 3D マップ切替";

  toggleButton.style.cssText = `
    height: 30px;
    min-width: 48px;
    padding: 0 10px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: white;
    color: #334155;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-left: 6px;
    order: 9999;
  `;

  headerControls.appendChild(toggleButton);

  // ---------------------------------
  // 3Dマップ表示領域
  // ---------------------------------
  const parent = mapElement.parentElement;

  if (getComputedStyle(parent).position === "static") {
    parent.style.position = "relative";
  }

  const map3DElement = document.createElement("div");

  map3DElement.id = "map-3d";

  map3DElement.style.cssText = `
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 500;
    display: none;
    background: #dbeafe;
  `;

  mapElement.insertAdjacentElement("afterend", map3DElement);

  // ---------------------------------
  // MapLibre 読み込み
  // ---------------------------------
  function loadMapLibre() {

    return new Promise((resolve, reject) => {

      if (window.maplibregl) {
        resolve();
        return;
      }

      const script = document.createElement("script");

      script.src =
        "https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.js";

      script.onload = resolve;

      script.onerror = () => {
        reject(new Error("MapLibreの読み込みに失敗しました。"));
      };

      document.head.appendChild(script);

    });

  }

  // ---------------------------------
  // 3Dマップ初期化
  // ---------------------------------
  async function create3DMap() {

    if (map3D) return;

    if (loading) return;

    loading = true;
    toggleButton.textContent = "読込中";

    try {

      await loadMapLibre();

      const center = map.getCenter();
      const zoom = map.getZoom();

      map3D = new maplibregl.Map({

        container: map3DElement,

        style: "https://tiles.openfreemap.org/styles/liberty",

        center: [center.lng, center.lat],

        zoom: zoom,

        pitch: 55,

        bearing: -20,

        maxPitch: 85,

        attributionControl: true

      });

      // ナビゲーション操作
      map3D.addControl(
        new maplibregl.NavigationControl({
          visualizePitch: true
        }),
        "bottom-right"
      );

      // 建物を立体表示
      map3D.on("load", () => {

        try {

          const style = map3D.getStyle();

          const vectorSource = Object.keys(style.sources)
            .find(key => style.sources[key].type === "vector");

          const firstSymbolLayer = style.layers.find(
            layer => layer.type === "symbol"
          );

          if (
            vectorSource &&
            !map3D.getLayer("custom-3d-buildings")
          ) {

            map3D.addLayer({

              id: "custom-3d-buildings",

              source: vectorSource,

              "source-layer": "building",

              type: "fill-extrusion",

              minzoom: 14,

              filter: [
                "all",
                ["has", "render_height"]
              ],

              paint: {

                "fill-extrusion-color": "#b8c3d1",

                "fill-extrusion-height": [
                  "to-number",
                  ["get", "render_height"],
                  0
                ],

                "fill-extrusion-base": [
                  "to-number",
                  ["get", "render_min_height"],
                  0
                ],

                "fill-extrusion-opacity": 0.85

              }

            }, firstSymbolLayer?.id);

          }

        } catch (error) {

          console.warn("3D建物レイヤー追加エラー:", error);

        }

      });

      map3D.on("error", event => {
        console.warn("3Dマップエラー:", event.error);
      });

      map3D.once("idle", () => {
        loading = false;
        toggleButton.textContent = "3D";
      });

    } catch (error) {

      console.error("3Dマップ初期化エラー:", error);

      loading = false;
      toggleButton.textContent = "3D";

      alert("3Dマップを読み込めませんでした。通信環境を確認してください。");

      if (map3D) {
        map3D.remove();
        map3D = null;
      }

    }

  }

  // =====================================
  // 2Dの観光スポットピンを3Dマップへ同期
  // =====================================

  const map3DMarkers = new Map();
  
// =====================================
// 3Dマップ：現在地・50m範囲表示
// =====================================

let map3DUserMarker = null;
let map3DUserCircle = null;

// 50mの円をGeoJSONで生成
function create3DUserCircleGeoJSON(lat, lng, radius = 50) {
  const coordinates = [];
  const earthRadius = 6378137;

  for (let i = 0; i <= 64; i++) {
    const angle = (i / 64) * Math.PI * 2;

    const latOffset =
      (radius / earthRadius) *
      Math.cos(angle) *
      (180 / Math.PI);

    const lngOffset =
      (radius / earthRadius) *
      Math.sin(angle) *
      (180 / Math.PI) /
      Math.cos(lat * Math.PI / 180);

    coordinates.push([
      lng + lngOffset,
      lat + latOffset
    ]);
  }

  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [coordinates]
    },
    properties: {}
  };
}

// 現在地を3Dマップに反映
function sync3DUserLocation() {

  if (!map3D || !map3D.loaded() || !currentUserPos) return;

  const lat = currentUserPos.lat;
  const lng = currentUserPos.lng;

  // 現在地マーカー
  if (!map3DUserMarker) {

    const element = document.createElement("div");

    element.style.cssText = `
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #2563eb;
      border: 3px solid white;
      box-shadow: 0 0 0 5px rgba(37,99,235,0.25);
    `;

    map3DUserMarker = new maplibregl.Marker({
      element: element,
      anchor: "center"
    })
      .setLngLat([lng, lat])
      .addTo(map3D);

  } else {

    map3DUserMarker.setLngLat([lng, lat]);

  }

  // 50m範囲の円
  const circleData = create3DUserCircleGeoJSON(
    lat,
    lng,
    DEFAULT_ALLOWED_RADIUS_M
  );

  const source = map3D.getSource("user-range-50m");

  if (!source) {

    map3D.addSource("user-range-50m", {
      type: "geojson",
      data: circleData
    });

    map3D.addLayer({
      id: "user-range-50m-fill",
      type: "fill",
      source: "user-range-50m",
      paint: {
        "fill-color": "#3b82f6",
        "fill-opacity": 0.15
      }
    });

    map3D.addLayer({
      id: "user-range-50m-line",
      type: "line",
      source: "user-range-50m",
      paint: {
        "line-color": "#2563eb",
        "line-width": 2
      }
    });

  } else {

    source.setData(circleData);

  }

  // 管理者設定に合わせて円の表示を切り替える
  const visibility = isRadius50mEnabled ? "visible" : "none";

  if (map3D.getLayer("user-range-50m-fill")) {
    map3D.setLayoutProperty(
      "user-range-50m-fill",
      "visibility",
      visibility
    );
  }

  if (map3D.getLayer("user-range-50m-line")) {
    map3D.setLayoutProperty(
      "user-range-50m-line",
      "visibility",
      visibility
    );
  }
}


  function sync3DPins() {

  if (!map3D || !window.maplibregl) return;

  // 既存ピンを削除
  map3DMarkers.forEach(marker => marker.remove());
  map3DMarkers.clear();

  const allEntries = [...spotMarkerEntries];

  allEntries.forEach(entry => {

    const spot = entry.spot;
    const leafletMarker = entry.marker;

    const lat = Number(spot.latitude);
    const lng = Number(spot.longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const meta = leafletMarker._pinMeta || {};

    const isAcquired = Boolean(meta.isAcquired);

    const isSelected =
      selectedLatLng &&
      isSameSpotLatLng([lat, lng], selectedLatLng);

    const element = document.createElement("div");

    element.style.cssText = `
      width: ${isSelected ? 56 : 28}px;
      height: ${isSelected ? 56 : 28}px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    `;

    if (isAcquired) {

      const img = document.createElement("img");

      img.src = resolveBadgeImageUrl(
        spot.spot_id,
        meta.badgeImagePath || ""
      );

      img.style.cssText = `
        width: ${isSelected ? 64 : 40}px;
        height: ${isSelected ? 64 : 40}px;
        object-fit: contain;
        border-radius: 50%;
        background: white;
      `;

      element.appendChild(img);

    } else {

      const img = document.createElement("img");

      img.src = "assets/pins/pin-default.svg";
      img.alt = "";

      img.style.cssText = `
        width: 100%;
        height: 100%;
        object-fit: contain;
      `;

      element.appendChild(img);

    }

    const popupContent = buildSpotPopupElement({
      spotId: spot.spot_id,
      name: spot.name,
      lat: lat,
      lng: lng,
      allowedRadiusM: entry.allowedRadiusM,
      presetDistanceM: entry.presetDistanceM,
      userPos: currentUserPos
    });

   const popup = new maplibregl.Popup({
  offset: 24,
  maxWidth: "300px",
  anchor: "bottom",
  closeButton: true,
  closeOnClick: false
}).setDOMContent(popupContent);
    const marker = new maplibregl.Marker({
      element: element,
      anchor: "bottom"
    })
      .setLngLat([lng, lat])
      .setPopup(popup)
      .addTo(map3D);

    map3DMarkers.set(entry.key, marker);

  });

  console.log("3Dピン同期完了:", map3DMarkers.size, "件");
}

  // loadPlaces後にも3Dピンを更新
  const originalUpdateUserLocationFor3D = updateUserLocation;

updateUserLocation = function(...args) {

  const result = originalUpdateUserLocationFor3D(...args);

  if (is3D && map3D && map3D.loaded()) {
    sync3DUserLocation();
  }

  return result;
};

  loadPlaces = async function(...args) {

    const result = await originalLoadPlacesFor3D(...args);

    if (is3D && map3D) {
      sync3DPins();
    }

    return result;

  };

  async function toggleMap() {

    if (loading) return;

   if (!is3D) {

  // 3Dへ切替
  const center = map.getCenter();
  const zoom = map.getZoom();

  map3DElement.style.display = "block";
  mapElement.style.visibility = "hidden";

  is3D = true;

  toggleButton.textContent = "2D";
  toggleButton.style.background = "#2563eb";
  toggleButton.style.color = "#ffffff";
  toggleButton.style.borderColor = "#2563eb";

  if (!map3D) {

    await create3DMap();

  } else {

    map3D.jumpTo({
      center: [center.lng, center.lat],
      zoom: zoom
    });

    map3D.resize();

  }

  // 2Dのピンを3Dへ同期
 if (map3D) {

  const syncWhenReady = () => {
    map3D.resize();
    sync3DPins();
    sync3DUserLocation();
  };

 if (map3D.loaded()) {
  syncWhenReady();
  sync3DUserLocation();
} else {
  map3D.once("load", () => {
    syncWhenReady();
    sync3DUserLocation();
  });
}

}

} else {

  // 2Dへ切替
  if (map3D) {

    const center = map3D.getCenter();
    const zoom = map3D.getZoom();

    map.setView(
      [center.lat, center.lng],
      zoom,
      { animate: false }
    );

  }

  map3DElement.style.display = "none";
  mapElement.style.visibility = "visible";

  is3D = false;

  toggleButton.textContent = "3D";
  toggleButton.style.background = "#ffffff";
  toggleButton.style.color = "#334155";
  toggleButton.style.borderColor = "#cbd5e1";

  setTimeout(() => {
    map.invalidateSize();
  }, 100);

}

  }

  toggleButton.addEventListener("click", toggleMap);
  

  // ---------------------------------
  // 画面サイズ変更対応
  // ---------------------------------
  window.addEventListener("resize", () => {

    if (is3D && map3D) {
      map3D.resize();
     sync3DUserLocation();
    }

  });

})();



function formatDistanceM(meters) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)}km`;
  }
  return `${meters.toFixed(1)}m`;
}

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
      refreshSpotPopups(currentUserPos);
      updateChallengeableSpotDock();
      loadPlaces(false);

      checkbox.addEventListener("change", () => {
        const enabled = checkbox.checked;
        isRadius50mEnabled = enabled;
        localStorage.setItem("admin_radius_50m", String(enabled));
        updateRadiusStatusLabel(enabled);
        syncRadiusCircleVisibility(enabled);

        refreshSpotPopups(currentUserPos);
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
// 0-3. kankoupage_2.html からの遷移ターゲット（2倍ピン強調＆吹き出し表示）
// =====================================
function readKankouJumpParams() {
  const urlParams = new URLSearchParams(window.location.search);
  const spotIdRaw = urlParams.get("spotId");
  const latRaw = urlParams.get("lat");
  const lngRaw = urlParams.get("lng");
  const nameRaw = urlParams.get("name");
  const focusRaw = urlParams.get("focus");

  const hasTarget = Boolean(
    spotIdRaw ||
    (latRaw != null && lngRaw != null && latRaw !== "" && lngRaw !== "") ||
    nameRaw
  );
  if (!hasTarget) return null;

  const lat = latRaw != null && latRaw !== "" ? Number(latRaw) : NaN;
  const lng = lngRaw != null && lngRaw !== "" ? Number(lngRaw) : NaN;

  return {
    spotId: spotIdRaw ? Number(spotIdRaw) : null,
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    name: nameRaw ? String(nameRaw).trim() : "",
    focus: focusRaw === "1" || focusRaw === "true" || hasTarget,
    applied: false
  };
}

let pendingKankouJump = readKankouJumpParams();

function normalizeMatchText(str = "") {
  return String(str)
    .normalize("NFKC")
    .replace(/（.*?）|\(.*?\)/g, "")
    .replace(/[\s\p{P}]+/gu, "")
    .toLowerCase()
    .trim();
}

function findMatchingMarkerEntryForKankouJump(target) {
  if (!target || !Array.isArray(spotMarkerEntries) || spotMarkerEntries.length === 0) {
    return null;
  }

  if (target.spotId != null && !Number.isNaN(target.spotId)) {
    const byId = spotMarkerEntries.find((e) => Number(e.spot?.spot_id) === target.spotId);
    if (byId) return byId;
  }

  if (target.lat != null && target.lng != null) {
    const targetLatLng = L.latLng(target.lat, target.lng);
    let closest = null;
    let minDist = Infinity;
    for (const entry of spotMarkerEntries) {
      if (!entry.marker || typeof entry.marker.getLatLng !== "function") continue;
      const d = targetLatLng.distanceTo(entry.marker.getLatLng());
      if (d < minDist) {
        minDist = d;
        closest = entry;
      }
    }
    if (closest && minDist <= 150) {
      return closest;
    }
  }

  if (target.name) {
    const normTarget = normalizeMatchText(target.name);
    const byName = spotMarkerEntries.find((e) => {
      const n = normalizeMatchText(e.spot?.name || "");
      return n && (n === normTarget || n.includes(normTarget) || normTarget.includes(n));
    });
    if (byName) return byName;
  }

  return null;
}

function focusKankouTargetSpot() {
  if (!pendingKankouJump || !pendingKankouJump.focus || pendingKankouJump.applied) {
    return false;
  }

  if (activeAreaFilter !== "all") {
    activeAreaFilter = "all";
    renderAreaFilterChips();
    loadPlaces(false);
    return true;
  }

  const matchedEntry = findMatchingMarkerEntryForKankouJump(pendingKankouJump);
  if (matchedEntry && matchedEntry.marker) {
    const targetLatLng = L.latLng(matchedEntry.marker.getLatLng());
    selectedLatLng = targetLatLng;
    pendingKankouJump.applied = true;

    map.setView(targetLatLng, 17, { animate: false });
    applyPinSizeToAllMarkers(targetLatLng);
    openSpotMarkerPopup(matchedEntry.marker, () => {
      applyPinSizeToAllMarkers(targetLatLng);
    });

    setTimeout(() => applyPinSizeToAllMarkers(targetLatLng), 120);
    setTimeout(() => applyPinSizeToAllMarkers(targetLatLng), 450);
    return true;
  }

  if (pendingKankouJump.lat != null && pendingKankouJump.lng != null) {
    const coordLatLng = L.latLng(pendingKankouJump.lat, pendingKankouJump.lng);
    selectedLatLng = coordLatLng;
    pendingKankouJump.applied = true;
    map.setView(coordLatLng, 17, { animate: false });
    applyPinSizeToAllMarkers(coordLatLng);
    return true;
  }

  return false;
}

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
      ? `当たり判定OFF中（現在地から ${formatDistanceM(distanceM)}）`
      : "当たり判定OFF中（どこからでも挑戦可能）";
  } else if (distanceM === null) {
    distBadge.style.color = "#64748b";
    distBadge.textContent = gpsStatusMessage
      ? `現在地を取得できませんでした。${gpsStatusMessage}`
      : "現在地を取得中…（圏内で挑戦可能）";
  } else if (isWithinRange) {
    distBadge.style.color = "#15803d";
    distBadge.style.fontWeight = "bold";
    distBadge.textContent = `圏内OK！（現在地から ${formatDistanceM(distanceM)}）`;
  } else {
    distBadge.style.color = "#b91c1c";
    distBadge.textContent = `あと ${formatDistanceM(distanceM - allowedRadiusM)} 近づこう（現在 ${formatDistanceM(distanceM)}）`;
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
          const msg = `ピンから離れています（現在 ${formatDistanceM(latestDistance)} / 許可 ${allowedRadiusM}m 以内）。`;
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
// 1-2. DB由来スポットデータの管理 & ピン描画
// =====================================
let allSpots = [];
let activeAreaFilter = "all";
let pendingAreaFit = false;
const knownApiCategories = new Set();

function getAreaFilterOptions() {
  const seen = new Set();
  const options = [];
  allSpots.forEach((s) => {
    const cat = typeof s.category === "string" ? s.category.trim() : "";
    if (cat && !seen.has(cat)) {
      seen.add(cat);
      options.push(cat);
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
      cancelInitialView();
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

// 通常スポットに使う青いピンアイコン
const defaultPinIcon = L.icon({
  iconUrl: "assets/pins/pin-default.svg",
  className: "custom-default-pin",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28]
});

// 検索ヒット・一覧選択・kankoupage遷移時に使う「2倍サイズ（56×56）」のピンアイコン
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
  const allMarkers = spotMarkerEntries.map((e) => e.marker);

  allMarkers.forEach((m) => {
    const meta = m._pinMeta || {};
    const shouldBeLarge = Boolean(targetLatLng && isSameSpotLatLng(m.getLatLng(), targetLatLng));

    if (meta.isAcquired) {
      m.setIcon(getAcquiredBadgeIcon(meta.spotId, meta.spotName, shouldBeLarge, meta.badgeImagePath || ""));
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

const acquiredPinIcon = L.icon({
  iconUrl: "assets/pins/pin-acquired.svg",
  className: "custom-acquired-pin",
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28]
});

const acquiredSpotIds = new Set();
const badgeImageMap = {};
const badgeIconCache = new Map();

function resolveBadgeImageUrl(spotId, badgeImagePath = "") {
  if (badgeImagePath && String(badgeImagePath).trim() !== "") {
    return String(badgeImagePath).trim();
  }
  const numId = Number(spotId);
  const key = String(numId);
  if (badgeImageMap[key]) {
    return badgeImageMap[key];
  }
  const paddedId = String(numId).padStart(2, "0");
  return `assets/badges/spot_${paddedId}.png`;
}

function getAcquiredBadgeIcon(spotId, spotName = "", isHighlighted = false, badgeImagePath = "") {
  const imgUrl = resolveBadgeImageUrl(spotId, badgeImagePath);
  const cacheKey = `${Number(spotId)}_${imgUrl}_${isHighlighted ? "1" : "0"}`;
  if (badgeIconCache.has(cacheKey)) {
    return badgeIconCache.get(cacheKey);
  }

  const circleSize = isHighlighted ? 80 : 40;
  const totalWidth = isHighlighted ? 84 : 42;
  const totalHeight = isHighlighted ? 96 : 48;
  const borderColor = isHighlighted ? "#ef4444" : "#10b981";
  const ringShadow = isHighlighted
    ? "0 0 0 5px rgba(239,68,68,0.35), 0 8px 18px rgba(0,0,0,0.45)"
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
          <span style="display: none; font-size: ${isHighlighted ? 40 : 20}px; line-height: 1;">🏅</span>
        </div>
        <div style="
          width: 0;
          height: 0;
          border-left: ${isHighlighted ? 12 : 6}px solid transparent;
          border-right: ${isHighlighted ? 12 : 6}px solid transparent;
          border-top: ${isHighlighted ? 16 : 8}px solid ${borderColor};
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

    localStorage.removeItem("collectedStamps");
    localStorage.removeItem(STAMP_USER_KEY);
    loadPlaces(false);
  } catch (err) {
    console.warn("獲得済みバッジ取得スキップ:", err);
  }
}

function refreshSpotPopups(userPos = null) {
  spotMarkerEntries.forEach(({ spot, allowedRadiusM, presetDistanceM, marker }) => {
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

// =====================================
// 2. PHP API設定 & 現在地（GPS）追跡
// =====================================
const API_URL = "api/spots.php";
const markers = typeof L.markerClusterGroup === "function"
  ? L.markerClusterGroup({
      maxClusterRadius: 60,
      disableClusteringAtZoom: 16,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false
    }).addTo(map)
  : L.layerGroup().addTo(map);
map.on("dragstart", cancelInitialView);
map.on("zoomstart", cancelInitialView);
if (typeof markers.on === "function") {
  markers.on("clusterclick", cancelInitialView);
}
const spotMarkerEntries = [];
let requestNumber = 0;

let searchReturnView = null;

function saveSearchReturnView() {
  if (searchReturnView !== null) return;

  const center = map.getCenter();

  searchReturnView = {
    center: L.latLng(center.lat, center.lng),
    zoom: map.getZoom()
  };
}

function restoreSearchReturnView() {
  if (searchReturnView === null) return;

  const savedView = searchReturnView;
  searchReturnView = null;

  map.setView(savedView.center, savedView.zoom, {
    animate: true
  });
}

let openPopupMarkerKey = null;
let suppressNextPopupRestore = false;
let searchNoResultMessage = null;

map.on("popupopen", (e) => {
  cancelInitialView();
  const src = e.popup && e.popup._source;
  openPopupMarkerKey = src && src._pinMeta ? src._pinMeta.key : null;
});
map.on("popupclose", () => {
  openPopupMarkerKey = null;
});

function openSpotMarkerPopup(marker, onShown = null) {
  if (!marker) return;
  const openAfterShown = () => {
    if (!markers.hasLayer(marker)) return;
    if (typeof onShown === "function") {
      onShown(marker);
    }
    marker.openPopup();
  };
  if (typeof markers.zoomToShowLayer === "function" && markers.hasLayer(marker)) {
    markers.zoomToShowLayer(marker, openAfterShown);
  } else {
    openAfterShown();
  }
}

function reopenPopupByKey(key) {
  if (!key) return;
  const found = spotMarkerEntries.find((e) => e.key === key);
  if (found) {
    openSpotMarkerPopup(found.marker);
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

const INITIAL_USER_ZOOM = 15;
const INITIAL_FALLBACK_MAX_ZOOM = 8;
const INITIAL_GEO_WAIT_MS = 3000;

let initialViewApplied = Boolean(pendingKankouJump && pendingKankouJump.focus);
let initialViewCancelledByUser = false;
let initialSpotsLoaded = false;
let initialGeoResolved = !("geolocation" in navigator);
let initialGeoTimerId = null;

function clearInitialGeoTimer() {
  if (initialGeoTimerId !== null) {
    clearTimeout(initialGeoTimerId);
    initialGeoTimerId = null;
  }
}

function cancelInitialView() {
  if (initialViewApplied) return;
  initialViewCancelledByUser = true;
  initialViewApplied = true;
  clearInitialGeoTimer();
}

function fitBoundsToAllSpots(spots = allSpots) {
  const latLngs = (spots || [])
    .map((s) => [Number(s.latitude), Number(s.longitude)])
    .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
  if (latLngs.length === 0) return false;
  const bounds = L.latLngBounds(latLngs);
  if (!bounds.isValid()) return false;
  map.fitBounds(bounds, {
    padding: [40, 40],
    maxZoom: INITIAL_FALLBACK_MAX_ZOOM
  });
  return true;
}

function applyInitialView() {
  if (pendingKankouJump && pendingKankouJump.focus && !pendingKankouJump.applied) {
    initialViewApplied = true;
    clearInitialGeoTimer();
    focusKankouTargetSpot();
    return true;
  }

  if (initialViewApplied || initialViewCancelledByUser) return false;
  if (!initialSpotsLoaded) return false;

  if (searchReturnView !== null) {
    initialViewApplied = true;
    clearInitialGeoTimer();
    if (!keyword || keyword.value.trim() === "") {
      restoreSearchReturnView();
    }
    return true;
  }

  if (currentUserPos) {
    initialViewApplied = true;
    clearInitialGeoTimer();
    map.setView([currentUserPos.lat, currentUserPos.lng], INITIAL_USER_ZOOM);
    updateNearbySpotsList(spotMarkerEntries);
    return true;
  }

  if (!initialGeoResolved) {
    return false;
  }

  initialViewApplied = true;
  clearInitialGeoTimer();
  if (fitBoundsToAllSpots(allSpots)) {
    updateNearbySpotsList(spotMarkerEntries);
  }
  return true;
}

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

  initialGeoResolved = true;
  clearInitialGeoTimer();

  if (centerMap) {
    cancelInitialView();
    firstGpsFix = false;
    map.setView([lat, lng], 18);
    loadPlaces(false);
  } else if (firstGpsFix) {
    firstGpsFix = false;
    applyInitialView();
  }
  refreshSpotPopups(currentUserPos);
  updateNearbySpotsList(spotMarkerEntries);
  updateChallengeableSpotDock();
}

if ("geolocation" in navigator) {
  initialGeoTimerId = setTimeout(() => {
    initialGeoTimerId = null;
    initialGeoResolved = true;
    applyInitialView();
  }, INITIAL_GEO_WAIT_MS);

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
        refreshSpotPopups(null);
        initialGeoResolved = true;
        clearInitialGeoTimer();
        applyInitialView();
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
    cancelInitialView();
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

function findRegisteredPins(query, targets) {
  const term = normalizePlaceName(query);
  if (!term) return [];
  const exact = [];
  const partial = [];
  const tokens = String(query || "")
    .trim()
    .split(/\s+/)
    .map(normalizePlaceName)
    .filter(Boolean);

  for (const target of targets) {
    const names = [target.name, ...(window.KobeMessages?.[target.name] || [])];
    if (target.name === "神戸ポートタワー") names.push("神户港口塔", "神戶港塔");
    const normalizedNames = names.map(normalizePlaceName).filter(Boolean);

    const geoAndTagFields = [
      target.prefecture,
      target.city,
      `${target.prefecture || ""}${target.city || ""}`,
      target.tags,
      ...String(target.tags || "").split(/\s+/)
    ]
      .map(normalizePlaceName)
      .filter(Boolean);

    if (normalizedNames.includes(term)) {
      exact.push(target);
      continue;
    }

    const allHaystacks = [...normalizedNames, ...geoAndTagFields];
    if (allHaystacks.some((val) => val.includes(term))) {
      partial.push(target);
    } else if (
      tokens.length > 1 &&
      tokens.every((tok) => allHaystacks.some((val) => val.includes(tok)))
    ) {
      partial.push(target);
    }
  }
  return exact.length ? exact : partial;
}

function getAllRegisteredPinTargets(spotsList = []) {
  return spotsList.map((spot) => ({
    key: `spot_${spot.spot_id}`,
    id: spot.spot_id,
    name: spot.name || "",
    area: typeof spot.category === "string" ? spot.category.trim() : "",
    prefecture: spot.prefecture || "",
    city: spot.city || "",
    tags: spot.tags || "",
    lat: Number(spot.latitude),
    lng: Number(spot.longitude)
  }));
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

function renderSpots(spots = [], highlightedKeys = null) {
  markers.clearLayers();
  spotMarkerEntries.length = 0;

  for (const spot of spots) {
    const spotIdNum = Number(spot.spot_id);
    if (spotIdNum > 0 && typeof spot.badge_image_path === "string" && spot.badge_image_path.trim() !== "") {
      badgeImageMap[String(spotIdNum)] = spot.badge_image_path.trim();
    }
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (spotCategory) {
      knownApiCategories.add(spotCategory);
    }
  }
  renderAreaFilterChips();

  const visibleEntries = [];
  const newMarkers = [];

  for (const spot of spots) {
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (activeAreaFilter !== "all" && spotCategory !== activeAreaFilter) {
      continue;
    }

    const key = `spot_${spot.spot_id}`;
    const spotLatLng = L.latLng(spot.latitude, spot.longitude);
    const isMatched =
      (highlightedKeys instanceof Set && highlightedKeys.has(key)) ||
      (selectedLatLng !== null && isSameSpotLatLng(spotLatLng, selectedLatLng));
    const isAcquired = acquiredSpotIds.has(Number(spot.spot_id));
    const badgeImagePath = typeof spot.badge_image_path === "string" ? spot.badge_image_path.trim() : "";

    let markerOptions;
    if (isAcquired) {
      markerOptions = { icon: getAcquiredBadgeIcon(spot.spot_id, spot.name, isMatched, badgeImagePath) };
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
      badgeName: spot.badge_name || "",
      badgeImagePath,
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

    newMarkers.push(marker);

    if (!isAcquired && isMatched) {
      requestAnimationFrame(() => forceMarkerDomSize(marker, true));
    }

    const entry = { spot, allowedRadiusM, presetDistanceM, marker, key };
    spotMarkerEntries.push(entry);
    visibleEntries.push(entry);
  }

  if (typeof markers.addLayers === "function") {
    markers.addLayers(newMarkers);
  } else {
    newMarkers.forEach((m) => m.addTo(markers));
  }

  return visibleEntries;
}

async function loadPlaces(isSearchSubmit = false) {
  const thisRequest = ++requestNumber;
  const popupKeyToRestore = openPopupMarkerKey;
  let suppressPopupRestore = suppressNextPopupRestore;
  suppressNextPopupRestore = false;
  const rawKeyword = keyword ? keyword.value.trim() : "";

  const searchQ = rawKeyword
    ? (typeof KobeLanguage !== "undefined" ? KobeLanguage.searchTerm(rawKeyword) : rawKeyword)
    : "";

  if (rawKeyword) {
    searchNoResultMessage = null;
  }

  const params = new URLSearchParams({ q: "" });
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

  let fetchedApiSpots = null;

  try {
    try {
      const response = await fetch(`${API_URL}?${params.toString()}`, { credentials: "include", cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        if (thisRequest !== requestNumber) return;
        if (Array.isArray(data.spots)) {
          fetchedApiSpots = data.spots;
          allSpots = data.spots;
        }
      }
    } catch (error) {
      if (thisRequest !== requestNumber) return;
      console.error("API取得エラー:", error);
    }

    if (thisRequest !== requestNumber) return;

    const activeSpots = fetchedApiSpots !== null ? fetchedApiSpots : allSpots;

    if (rawKeyword) {
      if (isSearchSubmit) {
        selectedLatLng = null;
      }

      const pinTargets = getAllRegisteredPinTargets(activeSpots).filter(
        pin => activeAreaFilter === "all" || pin.area === activeAreaFilter
      );
      let matches = findRegisteredPins(rawKeyword, pinTargets);
      if (!matches.length && searchQ && searchQ !== rawKeyword) {
        matches = findRegisteredPins(searchQ, pinTargets);
      }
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
          renderSpots(activeSpots, new Set());
          if (status) {
            status.textContent = "外部検索の取得に失敗しました。";
          }
          updateNearbySpotsList([]);
          return;
        }
      }

      renderSpots(activeSpots, matchedKeys);

      const matchedEntries = spotMarkerEntries.filter((e) =>
        matchedKeys.has(e.key)
      );
      const allMatchedMarkers = matchedEntries.map((e) => e.marker);

      if (allMatchedMarkers.length === 0) {
        suppressPopupRestore = true;
        selectedLatLng = null;

        if (keyword) {
          keyword.value = "";
        }

        renderSpots(activeSpots, null);

        if (currentUserPos) {
          map.setView(
            [currentUserPos.lat, currentUserPos.lng],
            18
          );
        } else {
          map.setView([34.7025, 135.1955], 15);
        }

        updateNearbySpotsList(spotMarkerEntries);
        applyPinSizeToAllMarkers(null);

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

        if (allMatchedMarkers.length === 1) {
          map.setView(selectedLatLng, 16, { animate: false });
          openSpotMarkerPopup(targetMarker, () => applyPinSizeToAllMarkers(selectedLatLng));
        } else {
          const group = L.featureGroup(allMatchedMarkers);
          map.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 16, animate: false });
          openSpotMarkerPopup(targetMarker, () => applyPinSizeToAllMarkers(selectedLatLng));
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
        updateNearbySpotsList(matchedEntries);
        if (selectedLatLng) {
          applyPinSizeToAllMarkers(selectedLatLng);
        }
      }
      return;
    }

    renderSpots(activeSpots, null);

    if (pendingKankouJump && pendingKankouJump.focus && !pendingKankouJump.applied) {
      focusKankouTargetSpot();
    }

    if (pendingAreaFit) {
      pendingAreaFit = false;
      if (activeAreaFilter !== "all") {
        const visibleMarkers = spotMarkerEntries.map((e) => e.marker);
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
      if (!initialSpotsLoaded) {
        initialSpotsLoaded = true;
        if (!(pendingKankouJump && pendingKankouJump.applied)) {
          applyInitialView();
        }
      }
      const totalVisible = spotMarkerEntries.length;
      if (status) {
        status.textContent =
          searchNoResultMessage ??
          (totalVisible > 0 ? `${totalVisible}件の施設を表示中` : "施設が見つかりません。");
      }
      updateNearbySpotsList(spotMarkerEntries);
      updateChallengeableSpotDock();
      if (selectedLatLng) {
        applyPinSizeToAllMarkers(selectedLatLng);
      }
    }
  } finally {
    if (thisRequest === requestNumber && searchButton) {
      searchButton.disabled = false;
    }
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
    cancelInitialView();
    saveSearchReturnView();
    loadPlaces(true);
  });
}

let moveTimer;
map.on("moveend", () => {
  clearTimeout(moveTimer);
  if (keyword && keyword.value.trim()) return;
  moveTimer = setTimeout(() => loadPlaces(false), 350);
});

renderAreaFilterChips();
loadPlaces(false);
loadAcquiredSpotIds();
initAdminRadiusToggle();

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
      refreshSpotPopups(currentUserPos);
      loadPlaces(false);
    }, 0);
  }
});

// =====================================
// 近くの観光スポット一覧を更新
// =====================================
function updateNearbySpotsList(entries = []) {
  const listEl = document.getElementById("nearby-list");
  if (!listEl) return;

  const hasUserPos = Boolean(currentUserPos);
  const baseLatLng = hasUserPos
    ? L.latLng(currentUserPos.lat, currentUserPos.lng)
    : map.getCenter();

  const noteEl = document.getElementById("nearby-list-note");
  if (noteEl) {
    noteEl.textContent = hasUserPos
      ? "現在地から近い順"
      : "地図の中心から近い順";
  }

  const items = [];

  entries.forEach(({ spot, marker }) => {
    const dist = baseLatLng.distanceTo([spot.latitude, spot.longitude]);

    items.push({
      name: spot.name || "観光スポット",
      distance: dist,
      marker
    });
  });

  items.sort((a, b) => a.distance - b.distance);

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

    const distText = formatDistanceM(item.distance);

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
      cancelInitialView();
      const targetLatLng = L.latLng(item.marker.getLatLng());

      selectedLatLng = targetLatLng;

      map.setView(targetLatLng, 17, { animate: false });
      openSpotMarkerPopup(item.marker, () => {
        applyPinSizeToAllMarkers(targetLatLng);
      });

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

    const allEntries = spotMarkerEntries || [];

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

    L.DomEvent.disableScrollPropagation(list);
    L.DomEvent.disableClickPropagation(list);

    list.addEventListener("wheel", (event) => {
        event.stopPropagation();
    }, { passive: true });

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
                約${formatDistanceM(distance)}
            </div>
        `;

        item.addEventListener("click", () => {
            cancelInitialView();
            const marker = entry.marker;

            if (marker && marker.getLatLng) {
                map.setView(marker.getLatLng(), 17, { animate: false });
                openSpotMarkerPopup(marker);
            }
        });

        list.appendChild(item);
    });

    dock.appendChild(list);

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

  if (keyword) {
    keyword.addEventListener("input", () => {

      if (keyword.value.trim() === "") {
        selectedLatLng = null;
        suppressNextPopupRestore = true;
        openPopupMarkerKey = null;
        map.closePopup();
        applyPinSizeToAllMarkers(null);

        if (typeof restoreSearchReturnView === "function") {
          restoreSearchReturnView();
        }

        loadPlaces(false);
        updateChallengeableSpotDock();
      }
    });
  }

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

  toggleBtn.addEventListener("click", () => {
    isSearchOnly = !isSearchOnly;
    applySearchOnlyState();
  });

  cardEl.appendChild(toggleBtn);

  applySearchOnlyState();

})();

// =====================================
// 追加機能：ピン拡大時に上の施設名吹き出し（Tooltip）を表示
// =====================================
(function initLargePinNameTooltip() {
  const style = document.createElement("style");
  style.textContent = `
    .large-pin-name-tooltip {
      background: #1e293b;
      color: #ffffff;
      border: 2px solid #ffffff;
      border-radius: 9999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
      white-space: nowrap;
      pointer-events: none;
    }
    .large-pin-name-tooltip::before {
      border-top-color: #1e293b !important;
    }
  `;
  document.head.appendChild(style);

  function syncLargePinTooltips(targetLatLng = selectedLatLng) {
    if (!Array.isArray(spotMarkerEntries)) return;

    spotMarkerEntries.forEach(({ marker, spot }) => {
      if (!marker || typeof marker.getLatLng !== "function") return;

      const isLarge = Boolean(
        targetLatLng && isSameSpotLatLng(marker.getLatLng(), targetLatLng)
      );

      if (isLarge) {
        const meta = marker._pinMeta || {};
        const rawName = meta.spotName || spot?.name || "";
        const displayName = localizeSpotName(rawName);
        const offsetY = meta.isAcquired ? -98 : -58;

        if (!marker.getTooltip()) {
          marker.bindTooltip(displayName, {
            permanent: true,
            direction: "top",
            offset: [0, offsetY],
            className: "large-pin-name-tooltip"
          });
        } else {
          marker.setTooltipContent(displayName);
          marker.getTooltip().options.offset = [0, offsetY];
        }

        if (!marker.isTooltipOpen()) {
          marker.openTooltip();
        }
      } else {
        if (marker.getTooltip()) {
          marker.closeTooltip();
          marker.unbindTooltip();
        }
      }
    });
  }

  const originalApplyPinSize = applyPinSizeToAllMarkers;
  applyPinSizeToAllMarkers = function (targetLatLng = selectedLatLng) {
    originalApplyPinSize(targetLatLng);
    syncLargePinTooltips(targetLatLng);
  };

  const originalRenderSpots = renderSpots;
  renderSpots = function (spots = [], highlightedKeys = null) {
    const result = originalRenderSpots(spots, highlightedKeys);
    syncLargePinTooltips(selectedLatLng);
    return result;
  };

  setTimeout(() => syncLargePinTooltips(selectedLatLng), 200);
})();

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
      refreshSpotPopups(currentUserPos);
      updateChallengeableSpotDock();
      loadPlaces(false);

      checkbox.addEventListener("change", () => {
        const enabled = checkbox.checked;
        isRadius50mEnabled = enabled;
        localStorage.setItem("admin_radius_50m", String(enabled));
        updateRadiusStatusLabel(enabled);
        syncRadiusCircleVisibility(enabled);

        refreshSpotPopups(currentUserPos);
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
      ? `当たり判定OFF中（現在地から ${formatDistanceM(distanceM)}）`
      : "当たり判定OFF中（どこからでも挑戦可能）";
  } else if (distanceM === null) {
    distBadge.style.color = "#64748b";
    distBadge.textContent = gpsStatusMessage
      ? `現在地を取得できませんでした。${gpsStatusMessage}`
      : "現在地を取得中…（圏内で挑戦可能）";
  } else if (isWithinRange) {
    distBadge.style.color = "#15803d";
    distBadge.style.fontWeight = "bold";
    distBadge.textContent = `圏内OK！（現在地から ${formatDistanceM(distanceM)}）`;
  } else {
    distBadge.style.color = "#b91c1c";
    distBadge.textContent = `あと ${formatDistanceM(distanceM - allowedRadiusM)} 近づこう（現在 ${formatDistanceM(distanceM)}）`;
  }
  popupContent.appendChild(distBadge);

  // 位置情報が未許可のときは、許可手順（ブラウザ別）と再取得ボタンを案内する（Issue #200）
  if (isRadius50mEnabled && distanceM === null && gpsPermissionDenied) {
    popupContent.appendChild(buildLocationGuideElement(false));
  }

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
          const msg = `ピンから離れています（現在 ${formatDistanceM(latestDistance)} / 許可 ${allowedRadiusM}m 以内）。`;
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
// 1-2. DB由来スポットデータの管理 & ピン描画
// =====================================
let allSpots = [];
let activeAreaFilter = "all";
// エリア絞り込みを切り替えた直後の loadPlaces でだけ、結果が画面内に入るよう地図を合わせる
let pendingAreaFit = false;
const knownApiCategories = new Set();

function getAreaFilterOptions() {
  const seen = new Set();
  const options = [];
  allSpots.forEach((s) => {
    const cat = typeof s.category === "string" ? s.category.trim() : "";
    if (cat && !seen.has(cat)) {
      seen.add(cat);
      options.push(cat);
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
      cancelInitialView();
      // 絞り込みが変わったら前回の検索0件メッセージは保持しない（Issue #198）
      searchNoResultMessage = null;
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
  const allMarkers = spotMarkerEntries.map((e) => e.marker);

  allMarkers.forEach((m) => {
    const meta = m._pinMeta || {};
    const shouldBeLarge = Boolean(targetLatLng && isSameSpotLatLng(m.getLatLng(), targetLatLng));

    if (meta.isAcquired) {
      m.setIcon(getAcquiredBadgeIcon(meta.spotId, meta.spotName, shouldBeLarge, meta.badgeImagePath || ""));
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
const badgeImageMap = {}; // { "1": "assets/badges/spot_01.png", ... } (APIから取得)
const badgeIconCache = new Map();

function resolveBadgeImageUrl(spotId, badgeImagePath = "") {
  if (badgeImagePath && String(badgeImagePath).trim() !== "") {
    return String(badgeImagePath).trim();
  }
  const numId = Number(spotId);
  const key = String(numId);
  if (badgeImageMap[key]) {
    return badgeImageMap[key];
  }
  const paddedId = String(numId).padStart(2, "0");
  return `assets/badges/spot_${paddedId}.png`;
}

function getAcquiredBadgeIcon(spotId, spotName = "", isHighlighted = false, badgeImagePath = "") {
  const imgUrl = resolveBadgeImageUrl(spotId, badgeImagePath);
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

function refreshSpotPopups(userPos = null) {
  spotMarkerEntries.forEach(({ spot, allowedRadiusM, presetDistanceM, marker }) => {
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

// =====================================
// 2. PHP API設定 & 現在地（GPS）追跡
// =====================================
const API_URL = "api/spots.php";
const markers = typeof L.markerClusterGroup === "function"
  ? L.markerClusterGroup({
      maxClusterRadius: 60,
      disableClusteringAtZoom: 16,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false
    }).addTo(map)
  : L.layerGroup().addTo(map);
map.on("dragstart", cancelInitialView);
map.on("zoomstart", cancelInitialView);
if (typeof markers.on === "function") {
  markers.on("clusterclick", cancelInitialView);
}
const spotMarkerEntries = [];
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
  cancelInitialView();
  const src = e.popup && e.popup._source;
  openPopupMarkerKey = src && src._pinMeta ? src._pinMeta.key : null;
});
map.on("popupclose", () => {
  openPopupMarkerKey = null;
});

function openSpotMarkerPopup(marker, onShown = null) {
  if (!marker) return;
  const openAfterShown = () => {
    if (!markers.hasLayer(marker)) return;
    if (typeof onShown === "function") {
      onShown(marker);
    }
    marker.openPopup();
  };
  if (typeof markers.zoomToShowLayer === "function" && markers.hasLayer(marker)) {
    markers.zoomToShowLayer(marker, openAfterShown);
  } else {
    openAfterShown();
  }
}

function reopenPopupByKey(key) {
  if (!key) return;
  const found = spotMarkerEntries.find((e) => e.key === key);
  if (found) {
    openSpotMarkerPopup(found.marker);
  }
}

const status = document.getElementById("status");
const locateError = document.getElementById("locate-error");
const keyword = document.getElementById("keyword");
const searchButton = document.getElementById("search-button");

// 検索ボタンの有効・無効は「入力が空かどうか」だけで一貫して決める（Issue #201）
// 初期表示・入力・検索完了・クリアなど全ての状態遷移でこの関数を通す
function updateSearchButtonState() {
  if (!searchButton) return;
  const hasKeyword = Boolean(keyword && keyword.value.trim() !== "");
  searchButton.disabled = !hasKeyword;
}
if (keyword) {
  keyword.addEventListener("input", updateSearchButtonState);
}
updateSearchButtonState();
const locateButton = document.getElementById("locate-button");

let currentUserPos = null;
let gpsStatusMessage = null;
let gpsPermissionDenied = false;
let userMarker = null;
let userRangeCircle = null;
let firstGpsFix = true;

const INITIAL_USER_ZOOM = 15;
const INITIAL_FALLBACK_MAX_ZOOM = 8;
const INITIAL_GEO_WAIT_MS = 3000;

let initialViewApplied = false;
let initialViewCancelledByUser = false;
let initialSpotsLoaded = false;
let initialGeoResolved = !("geolocation" in navigator);
let initialGeoTimerId = null;

function clearInitialGeoTimer() {
  if (initialGeoTimerId !== null) {
    clearTimeout(initialGeoTimerId);
    initialGeoTimerId = null;
  }
}

function cancelInitialView() {
  if (initialViewApplied) return;
  initialViewCancelledByUser = true;
  initialViewApplied = true;
  clearInitialGeoTimer();
}

function fitBoundsToAllSpots(spots = allSpots) {
  const latLngs = (spots || [])
    .map((s) => [Number(s.latitude), Number(s.longitude)])
    .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
  if (latLngs.length === 0) return false;
  const bounds = L.latLngBounds(latLngs);
  if (!bounds.isValid()) return false;
  map.fitBounds(bounds, {
    padding: [40, 40],
    maxZoom: INITIAL_FALLBACK_MAX_ZOOM
  });
  return true;
}

function applyInitialView() {
  if (initialViewApplied || initialViewCancelledByUser) return false;
  if (!initialSpotsLoaded) return false;

  // 1. 検索・クイズからの復帰ビュー（searchReturnView）が成立する場合は最優先
  if (searchReturnView !== null) {
    initialViewApplied = true;
    clearInitialGeoTimer();
    if (!keyword || keyword.value.trim() === "") {
      restoreSearchReturnView();
    }
    return true;
  }

  // 2. 現在地（デバッグ位置モック含む）が取得できている場合は現在地中心（zoom 15）
  if (currentUserPos) {
    initialViewApplied = true;
    clearInitialGeoTimer();
    map.setView([currentUserPos.lat, currentUserPos.lng], INITIAL_USER_ZOOM);
    updateNearbySpotsList(spotMarkerEntries);
    return true;
  }

  // 現在地取得待ち中（タイムアウト前・エラー未確定）なら待機
  if (!initialGeoResolved) {
    return false;
  }

  // 3. 現在地が取れない／拒否／3秒タイムアウト時は全スポットの全国俯瞰
  initialViewApplied = true;
  clearInitialGeoTimer();
  if (fitBoundsToAllSpots(allSpots)) {
    updateNearbySpotsList(spotMarkerEntries);
  }
  return true;
}

function updateUserLocation(lat, lng, centerMap = false) {
  currentUserPos = { lat, lng };
  hideLocateError();
  gpsStatusMessage = null;
  gpsPermissionDenied = false;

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

  initialGeoResolved = true;
  clearInitialGeoTimer();

  if (centerMap) {
    cancelInitialView();
    firstGpsFix = false;
    map.setView([lat, lng], 18);
    loadPlaces(false);
  } else if (firstGpsFix) {
    firstGpsFix = false;
    applyInitialView();
  }
  refreshSpotPopups(currentUserPos);
  updateNearbySpotsList(spotMarkerEntries);
  updateChallengeableSpotDock();
}

if ("geolocation" in navigator) {
  initialGeoTimerId = setTimeout(() => {
    initialGeoTimerId = null;
    initialGeoResolved = true;
    applyInitialView();
  }, INITIAL_GEO_WAIT_MS);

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
      gpsPermissionDenied = err.code === 1;
      if (!currentUserPos) {
        // 開いているポップアップ内の表示を「取得中…」から失敗案内へ切り替える
        refreshSpotPopups(null);
        initialGeoResolved = true;
        clearInitialGeoTimer();
        applyInitialView();
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 10000
    }
  );
}

// 位置情報が許可されていない場合の案内（Issue #200）
// 許可手順はブラウザ・端末ごとに異なるため、利用中のブラウザに合った手順を返す
function getLocationPermissionSteps() {
  const ua = navigator.userAgent || "";
  if (/Line\/|FBAN|FBAV|Instagram/.test(ua)) {
    return "アプリ内ブラウザでは位置情報を許可できない場合があります。メニューから「ブラウザで開く」を選んで通常のブラウザで開き直し、そこで位置情報を許可してください。";
  }
  if (/iPhone|iPad|iPod/.test(ua)) {
    return "Safariの場合：アドレスバーの左端にあるアイコン（「ぁあ」や鍵マーク）をタップ→「Webサイトの設定」→「位置情報」を「許可」に変更してください。あわせて「設定」アプリ→「プライバシーとセキュリティ」→「位置情報サービス」で、使っているブラウザが許可されているか確認してください。";
  }
  if (/Android/.test(ua)) {
    return "Chromeの場合：アドレスバーの左端にあるアイコンをタップ→「権限」→「位置情報」を「許可」に変更してください。";
  }
  if (/Firefox\//.test(ua)) {
    return "Firefoxの場合：アドレスバーの鍵アイコン→「このサイトの権限」→「位置情報の取得」を「許可」に変更してください。";
  }
  if (/Edg\//.test(ua)) {
    return "Edgeの場合：アドレスバーの鍵アイコン→「このサイトのアクセス許可」→「位置情報」を「許可」に変更してください。";
  }
  return "Chromeの場合：アドレスバーの左端にある鍵アイコン→「サイトの設定」→「位置情報」を「許可」に変更してください。";
}

function buildLocationGuideElement(centerMapOnRetry) {
  const guide = document.createElement("div");
  guide.style.fontSize = "12px";
  guide.style.margin = "0 0 8px";
  guide.style.padding = "8px";
  guide.style.background = "#f8fafc";
  guide.style.border = "1px solid #e2e8f0";
  guide.style.borderRadius = "6px";
  guide.style.color = "#334155";
  guide.style.textAlign = "left";

  const steps = document.createElement("div");
  steps.textContent = `位置情報の許可手順：${getLocationPermissionSteps()}`;
  guide.appendChild(steps);

  const note = document.createElement("div");
  note.style.marginTop = "4px";
  note.textContent = "許可を変更したら「現在地を再取得」を押してください（変更していない場合は再度失敗します）。";
  guide.appendChild(note);

  const retryButton = document.createElement("button");
  retryButton.type = "button";
  retryButton.style.width = "100%";
  retryButton.style.marginTop = "6px";
  retryButton.style.padding = "6px 10px";
  retryButton.style.borderRadius = "6px";
  retryButton.style.border = "1px solid #2563eb";
  retryButton.style.background = "#ffffff";
  retryButton.style.color = "#2563eb";
  retryButton.style.fontWeight = "bold";
  retryButton.style.cursor = "pointer";
  retryButton.textContent = "現在地を再取得";
  retryButton.addEventListener("click", (event) => {
    event.stopPropagation();
    requestCurrentLocation(centerMapOnRetry);
  });
  guide.appendChild(retryButton);

  return guide;
}

function hideLocateError() {
  if (!locateError) return;
  locateError.style.display = "none";
  locateError.textContent = "";
}

// 現在地エラーを専用バナーで表示する（Issue #222）
// #status は一覧パネル内（既定は「検索のみ表示」で非表示）にあるうえ、
// loadPlaces 等の表示更新で textContent が上書きされるため、現在地ボタン
// 押下経路では案内が視認できない。パネル状態や他更新に影響されない
// 独立要素（#locate-error）に表示し、成功するまで残す。
function showLocateError(err) {
  const messages = {
    1: "位置情報の利用が許可されていません。",
    2: "現在地を特定できませんでした。",
    3: "現在地の取得がタイムアウトしました。"
  };
  const message = messages[err.code] || "現在地の取得に失敗しました。";
  if (status) {
    status.textContent = message;
    if (err.code === 1) {
      // 未許可のときは、ステータス欄にも許可手順と再取得ボタンを出す（Issue #200）
      status.appendChild(buildLocationGuideElement(true));
    }
  }
  if (!locateError) return;
  locateError.textContent = "";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "locate-error-close";
  closeButton.setAttribute("aria-label", "案内を閉じる");
  closeButton.textContent = "×";
  closeButton.addEventListener("click", hideLocateError);
  locateError.appendChild(closeButton);

  const title = document.createElement("div");
  title.className = "locate-error-title";
  title.textContent = message;
  locateError.appendChild(title);

  if (err.code === 1) {
    locateError.appendChild(buildLocationGuideElement(true));
  } else if (err.code === 2 || err.code === 3) {
    const hint = document.createElement("div");
    hint.style.fontSize = "12px";
    hint.textContent = "電波の届く場所で、もう一度「現在地」ボタンを押してください。";
    locateError.appendChild(hint);
  }
  locateError.style.display = "block";
}

function requestCurrentLocation(centerMap = true) {
  if (!("geolocation" in navigator)) {
    if (status) status.textContent = "お使いのブラウザは位置情報に対応していません。";
    showLocateError({ code: 0 });
    if (locateError) {
      const title = locateError.querySelector(".locate-error-title");
      if (title) title.textContent = "お使いのブラウザは位置情報に対応していません。";
    }
    return;
  }

  hideLocateError();
  if (locateButton) locateButton.disabled = true;
  if (status) status.textContent = "現在地を取得しています…";

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (locateButton) locateButton.disabled = false;
      updateUserLocation(pos.coords.latitude, pos.coords.longitude, centerMap);
    },
    (err) => {
      if (locateButton) locateButton.disabled = false;
      gpsPermissionDenied = err.code === 1;
      showLocateError(err);
      // 開いているポップアップ内の案内も最新の状態にそろえる
      refreshSpotPopups(currentUserPos);
    },
    {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10000
    }
  );
}

if (locateButton) {
  locateButton.addEventListener("click", () => {
    cancelInitialView();
    requestCurrentLocation(true);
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

// 登録名と各言語の表示名・都道府県・市区町村・タグを、画面の言語に関係なく検索する。
function findRegisteredPins(query, targets) {
  const term = normalizePlaceName(query);
  if (!term) return [];
  const exact = [];
  const partial = [];
  const tokens = String(query || "")
    .trim()
    .split(/\s+/)
    .map(normalizePlaceName)
    .filter(Boolean);

  for (const target of targets) {
    const names = [target.name, ...(window.KobeMessages?.[target.name] || [])];
    if (target.name === "神戸ポートタワー") names.push("神户港口塔", "神戶港塔");
    const normalizedNames = names.map(normalizePlaceName).filter(Boolean);

    const geoAndTagFields = [
      target.prefecture,
      target.city,
      `${target.prefecture || ""}${target.city || ""}`,
      target.tags,
      ...String(target.tags || "").split(/\s+/)
    ]
      .map(normalizePlaceName)
      .filter(Boolean);

    if (normalizedNames.includes(term)) {
      exact.push(target);
      continue;
    }

    const allHaystacks = [...normalizedNames, ...geoAndTagFields];
    if (allHaystacks.some((val) => val.includes(term))) {
      partial.push(target);
    } else if (
      tokens.length > 1 &&
      tokens.every((tok) => allHaystacks.some((val) => val.includes(tok)))
    ) {
      partial.push(target);
    }
  }
  return exact.length ? exact : partial;
}

function getAllRegisteredPinTargets(spotsList = []) {
  return spotsList.map((spot) => ({
    key: `spot_${spot.spot_id}`,
    id: spot.spot_id,
    name: spot.name || "",
    area: typeof spot.category === "string" ? spot.category.trim() : "",
    prefecture: spot.prefecture || "",
    city: spot.city || "",
    tags: spot.tags || "",
    lat: Number(spot.latitude),
    lng: Number(spot.longitude)
  }));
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

function renderSpots(spots = [], highlightedKeys = null) {
  markers.clearLayers();
  spotMarkerEntries.length = 0;

  for (const spot of spots) {
    const spotIdNum = Number(spot.spot_id);
    if (spotIdNum > 0 && typeof spot.badge_image_path === "string" && spot.badge_image_path.trim() !== "") {
      badgeImageMap[String(spotIdNum)] = spot.badge_image_path.trim();
    }
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (spotCategory) {
      knownApiCategories.add(spotCategory);
    }
  }
  renderAreaFilterChips();

  const visibleEntries = [];
  const newMarkers = [];

  for (const spot of spots) {
    const spotCategory = typeof spot.category === "string" ? spot.category.trim() : "";
    if (activeAreaFilter !== "all" && spotCategory !== activeAreaFilter) {
      continue;
    }

    const key = `spot_${spot.spot_id}`;
    const spotLatLng = L.latLng(spot.latitude, spot.longitude);
    const isMatched =
      (highlightedKeys instanceof Set && highlightedKeys.has(key)) ||
      (selectedLatLng !== null && isSameSpotLatLng(spotLatLng, selectedLatLng));
    const isAcquired = acquiredSpotIds.has(Number(spot.spot_id));
    const badgeImagePath = typeof spot.badge_image_path === "string" ? spot.badge_image_path.trim() : "";

    let markerOptions;
    if (isAcquired) {
      markerOptions = { icon: getAcquiredBadgeIcon(spot.spot_id, spot.name, isMatched, badgeImagePath) };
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
      badgeName: spot.badge_name || "",
      badgeImagePath,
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

    newMarkers.push(marker);

    if (!isAcquired && isMatched) {
      requestAnimationFrame(() => forceMarkerDomSize(marker, true));
    }

    const entry = { spot, allowedRadiusM, presetDistanceM, marker, key };
    spotMarkerEntries.push(entry);
    visibleEntries.push(entry);
  }

  if (typeof markers.addLayers === "function") {
    markers.addLayers(newMarkers);
  } else {
    newMarkers.forEach((m) => m.addTo(markers));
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

  const params = new URLSearchParams({ q: "" });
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

  let fetchedApiSpots = null;

  try {
    try {
      const response = await fetch(`${API_URL}?${params.toString()}`, { credentials: "include", cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        if (thisRequest !== requestNumber) return;
        if (Array.isArray(data.spots)) {
          fetchedApiSpots = data.spots;
          allSpots = data.spots;
        }
      }
    } catch (error) {
      if (thisRequest !== requestNumber) return;
      console.error("API取得エラー:", error);
    }

    if (thisRequest !== requestNumber) return;

    const activeSpots = fetchedApiSpots !== null ? fetchedApiSpots : allSpots;

    // キーワードがある場合：まず登録ピンから照合し、見つからなければ外部検索APIで照合
    if (rawKeyword) {
      if (isSearchSubmit) {
        selectedLatLng = null;
      }

      const pinTargets = getAllRegisteredPinTargets(activeSpots).filter(
        pin => activeAreaFilter === "all" || pin.area === activeAreaFilter
      );
      let matches = findRegisteredPins(rawKeyword, pinTargets);
      if (!matches.length && searchQ && searchQ !== rawKeyword) {
        matches = findRegisteredPins(searchQ, pinTargets);
      }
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
          renderSpots(activeSpots, new Set());
          if (status) {
            status.textContent = "外部検索の取得に失敗しました。";
          }
          updateNearbySpotsList([]);
          return;
        }
      }

      renderSpots(activeSpots, matchedKeys);

      const matchedEntries = spotMarkerEntries.filter((e) =>
        matchedKeys.has(e.key)
      );
      const allMatchedMarkers = matchedEntries.map((e) => e.marker);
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
  renderSpots(activeSpots, null);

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
  updateNearbySpotsList(spotMarkerEntries);

  // 通常表示のサイズに戻す
  applyPinSizeToAllMarkers(null);

  // ステータス表示（検索語を含む0件メッセージを保持し、通常表示への
  // 復帰後に再描画されても上書きされずに残るようにする）
  searchNoResultMessage = `「${rawKeyword}」に一致するスポットは見つかりませんでした`;
  if (status) {
    status.textContent = searchNoResultMessage;
  }
  // #status は一覧パネル内にあるため、パネルが閉じていると0件メッセージが
  // 見えない。0件時はパネルを開いて結果なしを画面上で分かるようにする（Issue #198）
  if (typeof window.setSearchListPanelOpen === "function") {
    window.setSearchListPanelOpen(true);
  }

  updateChallengeableSpotDock();

  return;
}
      if (isSearchSubmit && allMatchedMarkers.length > 0) {
        const targetMarker = allMatchedMarkers[0];
        selectedLatLng = L.latLng(targetMarker.getLatLng());

        if (allMatchedMarkers.length === 1) {
          map.setView(selectedLatLng, 16, { animate: false });
          openSpotMarkerPopup(targetMarker, () => applyPinSizeToAllMarkers(selectedLatLng));
        } else {
          const group = L.featureGroup(allMatchedMarkers);
          map.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 16, animate: false });
          openSpotMarkerPopup(targetMarker, () => applyPinSizeToAllMarkers(selectedLatLng));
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
        updateNearbySpotsList(matchedEntries);
        if (selectedLatLng) {
          applyPinSizeToAllMarkers(selectedLatLng);
        }
      }
      return;
    }

    // キーワードなしの場合：通常表示（selectedLatLng は維持）
    renderSpots(activeSpots, null);

    // エリア絞り込み直後のみ、絞り込み結果が画面内に入るよう地図を移動する
    // （地図の移動・拡大のたびに呼ばれる通常の再描画では行わない）
    if (pendingAreaFit) {
      pendingAreaFit = false;
      if (activeAreaFilter !== "all") {
        const visibleMarkers = spotMarkerEntries.map((e) => e.marker);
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
      if (!initialSpotsLoaded) {
        initialSpotsLoaded = true;
        applyInitialView();
      }
      const totalVisible = spotMarkerEntries.length;
      if (status) {
        status.textContent =
          searchNoResultMessage ??
          (totalVisible > 0 ? `${totalVisible}件の施設を表示中` : "施設が見つかりません。");
      }
      updateNearbySpotsList(spotMarkerEntries);
      updateChallengeableSpotDock();
      if (selectedLatLng) {
        applyPinSizeToAllMarkers(selectedLatLng);
      }
    }
  } finally {
    if (thisRequest === requestNumber) {
      // 検索完了時も一律に有効化せず、入力の有無で状態をそろえる（Issue #201）
      updateSearchButtonState();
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
    cancelInitialView();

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
      refreshSpotPopups(currentUserPos);
      loadPlaces(false);
    }, 0);
  }
});

// =====================================
// 近くの観光スポット一覧を更新
// =====================================
function updateNearbySpotsList(entries = []) {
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

  entries.forEach(({ spot, marker }) => {
    const dist = baseLatLng.distanceTo([spot.latitude, spot.longitude]);

    items.push({
      name: spot.name || "観光スポット",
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

    const distText = formatDistanceM(item.distance);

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
      cancelInitialView();
      // 一覧パネルがポップアップに重なって隠れないよう、先にパネルを閉じる（Issue #199）
      if (typeof window.setSearchListPanelOpen === "function") {
        window.setSearchListPanelOpen(false);
      }
      const targetLatLng = L.latLng(item.marker.getLatLng());

      selectedLatLng = targetLatLng;

      map.setView(targetLatLng, 17, { animate: false });
      openSpotMarkerPopup(item.marker, () => {
        applyPinSizeToAllMarkers(targetLatLng);
      });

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

    const allEntries = spotMarkerEntries || [];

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
                約${formatDistanceM(distance)}
            </div>
        `;

        item.addEventListener("click", () => {
            cancelInitialView();
            const marker = entry.marker;

            if (marker && marker.getLatLng) {
                map.setView(marker.getLatLng(), 17, { animate: false });
                openSpotMarkerPopup(marker);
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

    // 「一覧を非表示」は一覧だけを閉じ、開いている詳細ポップアップは残す（Issue #199）
    const popupKeyBeforeToggle = openPopupMarkerKey;

    isSearchOnly = !isSearchOnly;

    applySearchOnlyState();

    if (popupKeyBeforeToggle && !openPopupMarkerKey) {
      setTimeout(() => reopenPopupByKey(popupKeyBeforeToggle), 250);
    }

  });

  cardEl.appendChild(toggleBtn);

  // 他の処理（検索0件時・一覧アイテム選択時）からパネルの開閉を制御するための公開関数
  window.setSearchListPanelOpen = (open) => {
    const nextIsSearchOnly = !open;
    if (isSearchOnly === nextIsSearchOnly) return;
    isSearchOnly = nextIsSearchOnly;
    applySearchOnlyState();
  };

  applySearchOnlyState();

})();


