function formatDistanceM(meters) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)}km`;
  }
  return `${meters.toFixed(1)}m`;
}

function playKankoreSound(name, options) {
  if (window.KankoreSound) {
    window.KankoreSound.play(name, options);
  }
}

// 挑戦可能範囲へ入った瞬間だけ効果音を鳴らすための前回状態（Issue #339）
const challengeableSpotIdsInRange = new Set();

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
  zoomControl: false,
  maxZoom: 19
}).setView([34.7025, 135.1955], 15);

map.attributionControl.setPosition("bottomleft");

applyLayoutPrefs();

setTimeout(() => {
  map.invalidateSize();
}, 300);

if (window.KankoreBaseMap) {
  window.KankoreBaseMap.mount(map);
} else {
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">' +
      'OpenStreetMap 貢献者</a>'
  }).addTo(map);
}

// =====================================
// 距離判定・ポップアップ生成の共通ヘルパー
// =====================================
const DEFAULT_ALLOWED_RADIUS_M = 50;

// =====================================
// アイテム所持・有効効果の状態管理
// =====================================
const mapItemState = {
  loggedIn: false,
  quantities: {},
  radiusExpandEffects: new Map(),
  peekEffects: new Map()
};

function formatItemRemainingMinutes(remainingSec) {
  return Math.max(1, Math.ceil(Math.max(0, Number(remainingSec || 0)) / 60));
}

function getActiveRadiusExpandEffect(spotId) {
  const numId = Number(spotId);
  if (!Number.isFinite(numId) || numId <= 0) return null;
  const eff = mapItemState.radiusExpandEffects.get(numId);
  if (!eff) return null;
  const remainingSec = Math.floor((eff.expiresAtMs - Date.now()) / 1000);
  if (remainingSec <= 0) {
    mapItemState.radiusExpandEffects.delete(numId);
    return null;
  }
  return {
    radius_m: Number(eff.radius_m) || 200,
    expires_at: eff.expires_at,
    remaining_sec: remainingSec
  };
}

function getActivePeekEffect(spotId) {
  const numId = Number(spotId);
  if (!Number.isFinite(numId) || numId <= 0) return null;
  const eff = mapItemState.peekEffects.get(numId);
  if (!eff) return null;
  const remainingSec = Math.floor((eff.expiresAtMs - Date.now()) / 1000);
  if (remainingSec <= 0) {
    mapItemState.peekEffects.delete(numId);
    return null;
  }
  return {
    expires_at: eff.expires_at,
    remaining_sec: remainingSec
  };
}

function resetMapItemState() {
  mapItemState.loggedIn = false;
  mapItemState.quantities = {};
  mapItemState.radiusExpandEffects.clear();
  mapItemState.peekEffects.clear();
}

async function loadMapItemState() {
  try {
    const res = await fetch("api/items/list.php", {
      credentials: "include",
      cache: "no-store"
    });
    if (!res.ok) {
      resetMapItemState();
      refreshSpotPopups(currentUserPos);
      return;
    }
    const data = await res.json().catch(() => null);
    if (!data || data.status !== "success" || !data.logged_in) {
      resetMapItemState();
      refreshSpotPopups(currentUserPos);
      return;
    }

    mapItemState.loggedIn = true;
    const nextQuantities = {};
    if (Array.isArray(data.items)) {
      data.items.forEach((item) => {
        if (item && typeof item.code === "string") {
          nextQuantities[item.code] = Math.max(0, Number(item.quantity || 0));
        }
      });
    }
    mapItemState.quantities = nextQuantities;

    mapItemState.radiusExpandEffects.clear();
    mapItemState.peekEffects.clear();
    const nowMs = Date.now();
    if (Array.isArray(data.active_effects)) {
      data.active_effects.forEach((ef) => {
        const spotIdNum = ef?.spot_id !== null && ef?.spot_id !== undefined ? Number(ef.spot_id) : NaN;
        const remainingSec = Math.max(0, Number(ef?.remaining_sec || 0));
        if (!Number.isFinite(spotIdNum) || spotIdNum <= 0 || remainingSec <= 0) return;

        const expiresAtMs = nowMs + remainingSec * 1000;
        if (ef.effect_type === "radius_expand") {
          const radiusM = Number(ef?.effect_params?.radius_m) || 200;
          mapItemState.radiusExpandEffects.set(spotIdNum, {
            radius_m: radiusM,
            expires_at: ef.expires_at || "",
            remaining_sec: remainingSec,
            expiresAtMs
          });
        } else if (ef.effect_type === "peek") {
          mapItemState.peekEffects.set(spotIdNum, {
            expires_at: ef.expires_at || "",
            remaining_sec: remainingSec,
            expiresAtMs
          });
        }
      });
    }

    refreshSpotPopups(currentUserPos);
  } catch (err) {
    console.warn("アイテム状態取得スキップ:", err);
    resetMapItemState();
    refreshSpotPopups(currentUserPos);
  }
}

function ticketText(label, value) {
  return localizeSpotName(label).replace("{n}", value);
}

function localizeSpotName(name) {
  if (!name) return "";
  return typeof KobeLanguage !== "undefined" && typeof KobeLanguage.text === "function"
    ? KobeLanguage.text(name)
    : name;
}

function getDistanceMeters(lat1, lng1, lat2, lng2) {
  return map.distance([lat1, lng1], [lat2, lng2]);
}

// =====================================
// ルート検索（GPSがON＝現在地を取得できている場合のみ）
// - スポットのポップアップに「現在地からルート検索」ボタンを追加する
// - GPSがOFF／未許可の間はボタンを無効化し、現在地が取れた時点で有効化する
// - 検索で施設がヒットしたら自動でルートを引き、Googleマップのように
//   ルート上へ「徒歩○分 ・ 自転車○分」の時間ラベルを表示する
// - ルート取得には OpenStreetMap 系の OSRM ルーティングサーバーを使う
//   （本番でアクセス数が多い場合は ROUTE_PROFILES のURLを自前サーバー等に差し替える）
// =====================================
const ROUTE_PROFILES = {
  foot: {
    label: "徒歩",
    url: "https://routing.openstreetmap.de/routed-foot/route/v1/driving"
  },
  bike: {
    label: "自転車",
    url: "https://routing.openstreetmap.de/routed-bike/route/v1/driving"
  },
  car: {
    label: "車",
    url: "https://routing.openstreetmap.de/routed-car/route/v1/driving"
  }
};

let activeRoute = null; // { destination, profile, geojson, distanceM, durationSec, origin, fetchedAt }
let routeLayerGroup = null;
let routePanelEl = null;
let routeAbortController = null;
let routeSearchInProgress = false;
let gpsRouteUnavailable = false; // 直近の現在地取得が失敗しているか
const routeSearchButtons = new Set();

// GPSがONで、現在地が使える状態かどうか
// （ブラウザからは端末のGPSスイッチ自体は読めないため、
//   「現在地を取得できていて、直近の取得エラーがない」ことをONとみなす）
function isGpsOnForRoute() {
  return Boolean(
    currentUserPos &&
    Number.isFinite(currentUserPos.lat) &&
    Number.isFinite(currentUserPos.lng) &&
    !gpsStatusMessage &&
    !gpsPermissionDenied &&
    !gpsRouteUnavailable
  );
}

function formatRouteDuration(durationSec) {
  const totalMinutes = Math.max(1, Math.round(durationSec / 60));
  if (totalMinutes < 60) return `約${totalMinutes}分`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `約${hours}時間` : `約${hours}時間${minutes}分`;
}

// ルート上のラベルや移動手段ボタン用の短い表記（例: 21分 / 1時間5分）
function formatRouteDurationShort(durationSec) {
  const totalMinutes = Math.max(1, Math.round(durationSec / 60));
  if (totalMinutes < 60) return `${totalMinutes}分`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}時間` : `${hours}時間${minutes}分`;
}

function updateRouteSearchButtons() {
  const gpsOn = isGpsOnForRoute();
  routeSearchButtons.forEach((button) => {
    button.disabled = !gpsOn;
    button.textContent = gpsOn
      ? "現在地からルート検索"
      : "GPSをONにするとルート検索できます";
    button.style.background = gpsOn ? "#ffffff" : "#f1f5f9";
    button.style.color = gpsOn ? "#2563eb" : "#94a3b8";
    button.style.borderColor = gpsOn ? "#2563eb" : "#cbd5e1";
    button.style.cursor = gpsOn ? "pointer" : "not-allowed";
  });
}

function createRouteSearchButton({ name, lat, lng }) {
  const button = document.createElement("button");
  button.type = "button";
  button.style.width = "100%";
  button.style.padding = "6px 10px";
  button.style.marginBottom = "8px";
  button.style.borderRadius = "6px";
  button.style.border = "1px solid #2563eb";
  button.style.fontWeight = "bold";

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    // 押した時点でもGPSの状態を再確認する（表示後にOFFになった場合に備える）
    if (!isGpsOnForRoute()) {
      updateRouteSearchButtons();
      alert("GPSがOFFのためルート検索できません。位置情報をONにして、現在地が表示されてからもう一度お試しください。");
      return;
    }
    searchRouteToSpot({ name, lat: Number(lat), lng: Number(lng) });
  });

  routeSearchButtons.add(button);
  // ポップアップ再描画で増え続けないよう、古いボタンから上限で間引く
  while (routeSearchButtons.size > 1000) {
    routeSearchButtons.delete(routeSearchButtons.values().next().value);
  }
  updateRouteSearchButtons();
  return button;
}

function ensureRoutePanel() {
  if (routePanelEl) return routePanelEl;

  routePanelEl = document.createElement("div");
  routePanelEl.id = "route-panel";
  routePanelEl.style.cssText = [
    "position: fixed",
    "left: 12px",
    "bottom: calc(16px + env(safe-area-inset-bottom, 0px))",
    "z-index: 1200",
    "width: min(420px, calc(100vw - 24px))",
    "box-sizing: border-box",
    "padding: 12px 14px",
    "background: rgba(255,255,255,0.97)",
    "border: 1px solid #e2e8f0",
    "border-radius: 12px",
    "box-shadow: 0 8px 24px rgba(15,23,42,0.25)",
    "color: #1e293b",
    "font-size: 14px",
    "display: none"
  ].join(";");

  const header = document.createElement("div");
  header.style.cssText = "display:flex; align-items:flex-start; gap:8px;";

  const title = document.createElement("div");
  title.className = "route-panel-title";
  title.style.cssText = "flex:1; font-weight:700; line-height:1.4;";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "ルートを消す");
  closeButton.title = "ルートを消す";
  closeButton.style.cssText = "border:none; background:none; font-size:20px; line-height:1; color:#64748b; cursor:pointer; padding:0 2px;";
  closeButton.addEventListener("click", clearRoute);

  header.appendChild(title);
  header.appendChild(closeButton);

  const summary = document.createElement("div");
  summary.className = "route-panel-summary";
  summary.style.cssText = "margin-top:4px; color:#334155;";

  const profileRow = document.createElement("div");
  profileRow.style.cssText = "display:flex; gap:6px; margin-top:10px;";

  Object.entries(ROUTE_PROFILES).forEach(([profile, config]) => {
    const profileButton = document.createElement("button");
    profileButton.type = "button";
    profileButton.dataset.routeProfile = profile;
    profileButton.textContent = config.label;
    profileButton.style.cssText = "flex:1; padding:6px 0; border-radius:9999px; border:1px solid #cbd5e1; background:#ffffff; color:#334155; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap;";
    profileButton.addEventListener("click", () => {
      if (!activeRoute) return;
      if (!isGpsOnForRoute()) {
        alert("GPSがOFFのためルートを再検索できません。位置情報をONにしてください。");
        return;
      }
      selectRouteProfile(profile);
    });
    profileRow.appendChild(profileButton);
  });

  routePanelEl.appendChild(header);
  routePanelEl.appendChild(summary);
  routePanelEl.appendChild(profileRow);
  document.body.appendChild(routePanelEl);
  return routePanelEl;
}

function renderRoutePanel(statusText = "") {
  const panel = ensureRoutePanel();
  if (!activeRoute && !statusText) {
    panel.style.display = "none";
    return;
  }

  panel.style.display = "block";
  const title = panel.querySelector(".route-panel-title");
  const summary = panel.querySelector(".route-panel-summary");

  if (activeRoute) {
    title.textContent = `${localizeSpotName(activeRoute.destination.name)} へのルート`;
    summary.textContent = statusText ||
      `${ROUTE_PROFILES[activeRoute.profile].label} ・ ${formatDistanceM(activeRoute.distanceM)} ・ ${formatRouteDuration(activeRoute.durationSec)}`;
  } else {
    title.textContent = "ルート検索";
    summary.textContent = statusText;
  }

  panel.querySelectorAll("[data-route-profile]").forEach((button) => {
    const profile = button.dataset.routeProfile;
    const isActive = activeRoute && profile === activeRoute.profile;
    const profileRoute = activeRoute?.routesByProfile?.[profile];
    button.textContent = profileRoute
      ? `${ROUTE_PROFILES[profile].label} ${formatRouteDurationShort(profileRoute.durationSec)}`
      : ROUTE_PROFILES[profile].label;
    button.style.background = isActive ? "#2563eb" : "#ffffff";
    button.style.color = isActive ? "#ffffff" : "#334155";
    button.style.borderColor = isActive ? "#2563eb" : "#cbd5e1";
  });
}

// 「徒歩21分 ・ 自転車7分」のような、ルート上に置く時間ラベルの文言
function buildRouteTimeLabelText(routesByProfile) {
  const parts = [];
  if (routesByProfile?.foot) {
    parts.push(`徒歩 ${formatRouteDurationShort(routesByProfile.foot.durationSec)}`);
  }
  if (routesByProfile?.bike) {
    parts.push(`自転車 ${formatRouteDurationShort(routesByProfile.bike.durationSec)}`);
  }
  return parts.join(" ・ ");
}

// ルートのちょうど中間地点（距離の半分の位置）を返す
function getRouteMidpointLatLng(coordinates) {
  if (!coordinates?.length) return null;
  if (coordinates.length === 1) return L.latLng(coordinates[0][1], coordinates[0][0]);

  const segmentLengths = [];
  let totalLength = 0;
  for (let i = 1; i < coordinates.length; i++) {
    const length = map.distance(
      [coordinates[i - 1][1], coordinates[i - 1][0]],
      [coordinates[i][1], coordinates[i][0]]
    );
    segmentLengths.push(length);
    totalLength += length;
  }

  let remaining = totalLength / 2;
  for (let i = 0; i < segmentLengths.length; i++) {
    if (remaining <= segmentLengths[i]) {
      const ratio = segmentLengths[i] === 0 ? 0 : remaining / segmentLengths[i];
      const [lng1, lat1] = coordinates[i];
      const [lng2, lat2] = coordinates[i + 1];
      return L.latLng(lat1 + (lat2 - lat1) * ratio, lng1 + (lng2 - lng1) * ratio);
    }
    remaining -= segmentLengths[i];
  }

  const last = coordinates[coordinates.length - 1];
  return L.latLng(last[1], last[0]);
}

function ensureRouteLabelStyle() {
  if (document.getElementById("route-time-label-style")) return;
  const style = document.createElement("style");
  style.id = "route-time-label-style";
  style.textContent = ".route-time-label-icon { background: transparent; border: none; }";
  document.head.appendChild(style);
}

function drawRouteOn2DMap(coordinates, labelText = "") {
  const latLngs = coordinates.map(([lng, lat]) => [lat, lng]);

  if (routeLayerGroup) {
    map.removeLayer(routeLayerGroup);
  }

  const layers = [
    L.polyline(latLngs, { color: "#ffffff", weight: 9, opacity: 0.9 }),
    L.polyline(latLngs, { color: "#2563eb", weight: 5, opacity: 0.95 })
  ];

  // Googleマップのように、ルートの中間地点へ徒歩・自転車の時間ラベルを置く
  const midpoint = labelText ? getRouteMidpointLatLng(coordinates) : null;
  if (midpoint) {
    ensureRouteLabelStyle();
    const labelMarker = L.marker(midpoint, {
      interactive: true,
      keyboard: false,
      icon: L.divIcon({
        className: "route-time-label-icon",
        html: `<div style="transform:translate(-50%,-50%); display:inline-block; white-space:nowrap; padding:5px 12px; background:#ffffff; border:2px solid #2563eb; border-radius:9999px; box-shadow:0 3px 10px rgba(15,23,42,0.3); color:#1e3a8a; font-size:13px; font-weight:700; cursor:pointer;">${labelText}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      })
    });
    // ラベルをタップすると徒歩⇔自転車のルート表示を切り替える
    labelMarker.on("click", () => {
      if (activeRoute) {
        selectRouteProfile(activeRoute.profile === "foot" ? "bike" : "foot");
      }
    });
    layers.push(labelMarker);
  }

  routeLayerGroup = L.layerGroup(layers).addTo(map);

  return L.latLngBounds(latLngs);
}

function clearRoute() {
  if (routeAbortController) {
    routeAbortController.abort();
    routeAbortController = null;
  }
  routeSearchInProgress = false;
  activeRoute = null;

  if (routeLayerGroup) {
    map.removeLayer(routeLayerGroup);
    routeLayerGroup = null;
  }

  renderRoutePanel("");
  // 3Dマップ側にもルート削除を伝える
  window.dispatchEvent(new CustomEvent("route-updated", {
    detail: { geojson: null, fitBounds: false }
  }));
}

async function searchRouteToSpot(destination, profile = activeRoute?.profile || "foot", options = {}) {
  const { fitBounds = true, silent = false } = options;

  if (!isGpsOnForRoute()) {
    updateRouteSearchButtons();
    if (!silent) {
      alert("GPSがOFFのためルート検索できません。位置情報をONにして、現在地が表示されてからもう一度お試しください。");
    }
    return false;
  }
  if (!destination || !Number.isFinite(destination.lat) || !Number.isFinite(destination.lng)) {
    return false;
  }

  const origin = { lat: currentUserPos.lat, lng: currentUserPos.lng };
  if (!ROUTE_PROFILES[profile]) profile = "foot";

  if (routeAbortController) routeAbortController.abort();
  const abortController = new AbortController();
  routeAbortController = abortController;
  routeSearchInProgress = true;

  // 検索中も前回のルートは残し、パネルに状態だけ出す
  const previousRoute = activeRoute?.geojson ? activeRoute : null;
  if (previousRoute) {
    // 検索中は新しい目的地・移動手段をパネルに出しつつ、前回の線は残す
    activeRoute = { ...previousRoute, destination, profile };
  } else {
    activeRoute = {
      destination,
      profile,
      geojson: null,
      distanceM: 0,
      durationSec: 0,
      origin,
      fetchedAt: 0
    };
  }
  renderRoutePanel("ルートを検索しています…");

  try {
    // 徒歩・自転車・車の時間を同時に出せるよう、全プロファイルを並行取得する
    const fetchProfileRoute = async (profileKey) => {
      const coordinates = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
      const url = `${ROUTE_PROFILES[profileKey].url}/${coordinates}?overview=full&geometries=geojson&steps=false`;
      const res = await fetch(url, { signal: abortController.signal });
      if (!res.ok) throw new Error(`ルート検索APIエラー: ${res.status}`);
      const data = await res.json();
      const route = data?.routes?.[0];
      if (data?.code !== "Ok" || !route?.geometry?.coordinates?.length) {
        throw new Error("ルートが見つかりませんでした。");
      }
      return {
        distanceM: Number(route.distance) || 0,
        durationSec: Number(route.duration) || 0,
        geometry: route.geometry
      };
    };

    const profileKeys = Object.keys(ROUTE_PROFILES);
    const results = await Promise.allSettled(profileKeys.map(fetchProfileRoute));
    if (abortController.signal.aborted) return false;

    const routesByProfile = {};
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        routesByProfile[profileKeys[index]] = result.value;
      }
    });

    const selectedRoute = routesByProfile[profile];
    if (!selectedRoute) {
      throw new Error("ルートが見つかりませんでした。");
    }

    const geojson = {
      type: "Feature",
      properties: {},
      geometry: selectedRoute.geometry
    };

    activeRoute = {
      destination,
      profile,
      geojson,
      distanceM: selectedRoute.distanceM,
      durationSec: selectedRoute.durationSec,
      routesByProfile,
      labelText: buildRouteTimeLabelText(routesByProfile),
      origin,
      fetchedAt: Date.now()
    };

    const bounds = drawRouteOn2DMap(selectedRoute.geometry.coordinates, activeRoute.labelText);
    renderRoutePanel("");

    // 3Dマップ側にも同じルートと時間ラベルを描く
    window.dispatchEvent(new CustomEvent("route-updated", {
      detail: { geojson, fitBounds }
    }));

    if (fitBounds && bounds.isValid()) {
      cancelInitialView();
      map.fitBounds(bounds, { paddingTopLeft: [40, 40], paddingBottomRight: [40, 190] });
    }
    // ルート表示後も、検索した施設の大きいピンを維持する
    if (selectedLatLng) {
      applyPinSizeToAllMarkers(selectedLatLng);
    }
    return true;
  } catch (err) {
    if (err?.name === "AbortError") return false;
    console.error("ルート検索エラー:", err);
    activeRoute = previousRoute;
    renderRoutePanel(activeRoute ? "ルートを更新できませんでした。通信環境を確認してください。" : "");
    if (!silent) {
      alert("ルートを検索できませんでした。通信環境を確認して、もう一度お試しください。");
    }
    return false;
  } finally {
    if (routeAbortController === abortController) {
      routeSearchInProgress = false;
    }
  }
}

// 移動中は、一定距離進んだら現在地から自動でルートを引き直す
function maybeRefreshRouteForMovedUser() {
  if (!activeRoute?.geojson || routeSearchInProgress || !isGpsOnForRoute()) return;

  const movedM = getDistanceMeters(
    activeRoute.origin.lat,
    activeRoute.origin.lng,
    currentUserPos.lat,
    currentUserPos.lng
  );
  const elapsedMs = Date.now() - activeRoute.fetchedAt;

  if (movedM >= 50 && elapsedMs >= 20000) {
    searchRouteToSpot(activeRoute.destination, activeRoute.profile, {
      fitBounds: false,
      silent: true
    });
  }
}

// 取得済みの徒歩・自転車・車ルートを、再取得せずに切り替えて描き直す
function selectRouteProfile(profile) {
  if (!activeRoute) return false;

  const profileRoute = activeRoute.routesByProfile?.[profile];
  if (!profileRoute) {
    // その移動手段だけ取得できていなかった場合は取り直す
    return searchRouteToSpot(activeRoute.destination, profile);
  }
  if (profile === activeRoute.profile) return true;

  activeRoute = {
    ...activeRoute,
    profile,
    geojson: {
      type: "Feature",
      properties: {},
      geometry: profileRoute.geometry
    },
    distanceM: profileRoute.distanceM,
    durationSec: profileRoute.durationSec
  };

  drawRouteOn2DMap(profileRoute.geometry.coordinates, activeRoute.labelText);
  if (selectedLatLng) {
    applyPinSizeToAllMarkers(selectedLatLng);
  }
  renderRoutePanel("");
  window.dispatchEvent(new CustomEvent("route-updated", {
    detail: { geojson: activeRoute.geojson, fitBounds: false }
  }));
  return true;
}

// 3Dマップ側から現在のルートと時間ラベルを取得できるようにする
window.getActiveRouteGeoJSON = () => activeRoute?.geojson || null;
window.getActiveRouteLabel = () => {
  if (!activeRoute?.labelText || !activeRoute?.geojson?.geometry?.coordinates?.length) {
    return null;
  }
  const midpoint = getRouteMidpointLatLng(activeRoute.geojson.geometry.coordinates);
  return midpoint
    ? { text: activeRoute.labelText, lngLat: [midpoint.lng, midpoint.lat] }
    : null;
};
window.toggleFootBikeRoute = () => {
  if (activeRoute) {
    selectRouteProfile(activeRoute.profile === "foot" ? "bike" : "foot");
  }
};
window.clearRoute = clearRoute;


function buildSpotPopupElement({
  spotId,
  name,
  lat,
  lng,
  allowedRadiusM = DEFAULT_ALLOWED_RADIUS_M,
  presetDistanceM = null,
  userPos
}) {
  const baseAllowedRadiusM = Number(allowedRadiusM) || DEFAULT_ALLOWED_RADIUS_M;
  const popupContent = document.createElement("div");
  popupContent.className = "tourism-popup";

  const title = document.createElement("div");
  title.className = "tourism-title font-bold text-sm";
  title.textContent = localizeSpotName(name);
  popupContent.appendChild(title);

  const distBadge = document.createElement("div");
  distBadge.style.fontSize = "12px";
  distBadge.style.margin = "4px 0 8px";
  popupContent.appendChild(distBadge);

  const locationGuideContainer = document.createElement("div");
  popupContent.appendChild(locationGuideContainer);

  const ticketArea = document.createElement("div");
  ticketArea.className = "spot-ticket-area";
  popupContent.appendChild(ticketArea);

  const quizButton = document.createElement("button");
  quizButton.type = "button";
  quizButton.style.width = "100%";
  quizButton.style.padding = "6px 10px";
  quizButton.style.borderRadius = "6px";
  quizButton.style.border = "none";
  quizButton.style.fontWeight = "bold";
  popupContent.appendChild(createRouteSearchButton({ name, lat, lng }));
  popupContent.appendChild(quizButton);

  function navigateToQuiz(effectiveRadiusM, skipRangeCheck = false) {
    const activePos = currentUserPos || userPos;
    if (!skipRangeCheck && isRadius50mEnabled) {
      if (!activePos) {
        alert("現在地を取得できていません。位置情報を許可してください。");
        return;
      }
      const latestDistance = getDistanceMeters(activePos.lat, activePos.lng, lat, lng);
      if (latestDistance > effectiveRadiusM) {
        const msg = `ピンから離れています（現在 ${formatDistanceM(latestDistance)} / 許可 ${effectiveRadiusM}m 以内）。`;
        alert(typeof KobeLanguage !== "undefined" ? KobeLanguage.text(msg) : msg);
        return;
      }
    }

    const qParams = new URLSearchParams({
      spot_id: spotId,
      name: name
    });
    if (activePos) {
      qParams.set("lat", activePos.lat);
      qParams.set("lng", activePos.lng);
    }
    location.href = `quiz.html?${qParams.toString()}`;
  }

  function renderPopupState() {
    const activeRangeEffect = getActiveRadiusExpandEffect(spotId);
    const activePeekEffect = getActivePeekEffect(spotId);
    const effectiveAllowedRadiusM = activeRangeEffect
      ? (Number(activeRangeEffect.radius_m) || 200)
      : baseAllowedRadiusM;

    const activeUserPos = currentUserPos || userPos;
    let distanceM = presetDistanceM;
    if (activeUserPos && typeof activeUserPos.lat === "number" && typeof activeUserPos.lng === "number") {
      distanceM = getDistanceMeters(activeUserPos.lat, activeUserPos.lng, lat, lng);
    }

    const isWithinRange = distanceM !== null && distanceM <= effectiveAllowedRadiusM;
    const canChallenge = !isRadius50mEnabled || isWithinRange;
    const canPeek = !canChallenge && Boolean(activePeekEffect);

    distBadge.style.fontWeight = "normal";
    if (!isRadius50mEnabled) {
      distBadge.style.color = "#d97706";
      distBadge.style.fontWeight = "bold";
      distBadge.textContent = distanceM !== null
        ? `当たり判定OFF中（現在地から ${formatDistanceM(distanceM)}）`
        : "当たり判定OFF中（どこからでも挑戦可能）";
    } else if (distanceM === null) {
      distBadge.style.color = "#64748b";
      if (activeRangeEffect) {
        const mins = formatItemRemainingMinutes(activeRangeEffect.remaining_sec);
        distBadge.textContent = gpsStatusMessage
          ? `${localizeSpotName("チケット効果中")}（${ticketText("{n}m圏内", effectiveAllowedRadiusM)}・${ticketText("残り約{n}分", mins)}）／${localizeSpotName("現在地を取得できませんでした。")}${gpsStatusMessage}`
          : `${localizeSpotName("チケット効果中")}（${ticketText("{n}m圏内", effectiveAllowedRadiusM)}・${ticketText("残り約{n}分", mins)}）／${localizeSpotName("現在地を取得中…")}`;
      } else {
        distBadge.textContent = gpsStatusMessage
          ? `現在地を取得できませんでした。${gpsStatusMessage}`
          : "現在地を取得中…（圏内で挑戦可能）";
      }
    } else if (isWithinRange) {
      distBadge.style.color = "#15803d";
      distBadge.style.fontWeight = "bold";
      if (activeRangeEffect) {
        const mins = formatItemRemainingMinutes(activeRangeEffect.remaining_sec);
        distBadge.textContent = `${localizeSpotName("チケット効果中")}（${ticketText("{n}m圏内", effectiveAllowedRadiusM)}・${ticketText("残り約{n}分", mins)}）／${ticketText("圏内OK！（現在地から {n}）", formatDistanceM(distanceM))}`;
      } else {
        distBadge.textContent = `圏内OK！（現在地から ${formatDistanceM(distanceM)}）`;
      }
    } else {
      distBadge.style.color = "#b91c1c";
      if (activeRangeEffect) {
        const mins = formatItemRemainingMinutes(activeRangeEffect.remaining_sec);
        distBadge.textContent = `${localizeSpotName("チケット効果中")}：${ticketText("あと {n} 近づこう", formatDistanceM(distanceM - effectiveAllowedRadiusM))}（${ticketText("{n}m圏内", effectiveAllowedRadiusM)}・${ticketText("残り約{n}分", mins)}）`;
      } else {
        distBadge.textContent = `あと ${formatDistanceM(distanceM - effectiveAllowedRadiusM)} 近づこう（現在 ${formatDistanceM(distanceM)}）`;
      }
    }

    // 位置情報が未許可のときの許可手順と再取得ボタンは、専用バナー
    // （#locate-error）に一本化する（Issue #310）。ポップアップ内にも
    // 手順本体を出すと、バナーと同時表示で手順が2か所に重複するため、
    // ここでは短い誘導文だけを表示する（Issue #408）。
    locationGuideContainer.innerHTML = "";
    if (isRadius50mEnabled && distanceM === null && gpsPermissionDenied) {
      const guideNote = document.createElement("div");
      guideNote.style.fontSize = "12px";
      guideNote.style.margin = "0 0 8px";
      guideNote.style.color = "#64748b";
      guideNote.style.textAlign = "left";
      guideNote.textContent = "位置情報の許可手順は、画面上の案内バナーに表示しています。";
      locationGuideContainer.appendChild(guideNote);
    }

    // チケット操作エリア
    ticketArea.innerHTML = "";
    const rangeTicketQty = Number(mapItemState.quantities.range_ticket || 0);
    if (activeRangeEffect) {
      const mins = formatItemRemainingMinutes(activeRangeEffect.remaining_sec);
      const statusEl = document.createElement("div");
      statusEl.className = "spot-ticket-status";
      statusEl.textContent = `${localizeSpotName("範囲拡大チケット効果中")}（${ticketText("残り約{n}分", mins)}）`;
      ticketArea.appendChild(statusEl);
      ticketArea.style.display = "flex";
    } else if (
      mapItemState.loggedIn &&
      isRadius50mEnabled &&
      distanceM !== null &&
      distanceM > baseAllowedRadiusM &&
      rangeTicketQty >= 1
    ) {
      const useRangeBtn = document.createElement("button");
      useRangeBtn.type = "button";
      useRangeBtn.className = "spot-ticket-btn";
      useRangeBtn.textContent = `${localizeSpotName("範囲拡大チケットを使う")}（${ticketText("残り{n}枚", rangeTicketQty)}）`;
      useRangeBtn.addEventListener("click", async () => {
        const ok = confirm(
          localizeSpotName("範囲拡大チケットを1枚使います。30分間、このスポットの判定範囲が200mに広がります。使用した時点で消費され、アプリを閉じても時間は進みます。よろしいですか？")
        );
        if (!ok) return;

        useRangeBtn.disabled = true;
        try {
          const res = await fetch("api/items/use.php", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              item_code: "range_ticket",
              spot_id: Number(spotId)
            })
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data || data.status !== "success") {
            playKankoreSound("error");
            alert(localizeSpotName(data?.message || "範囲拡大チケットの使用に失敗しました"));
            useRangeBtn.disabled = false;
            return;
          }

          if (data.consumed === false) {
            alert(localizeSpotName(data.message || "管理者アカウントではチケットは消費されません"));
            useRangeBtn.disabled = false;
            return;
          }

          if (typeof data.remaining === "number" && Number.isFinite(data.remaining)) {
            mapItemState.quantities.range_ticket = Math.max(0, data.remaining);
          } else {
            mapItemState.quantities.range_ticket = Math.max(0, rangeTicketQty - 1);
          }

          const remSec = Math.max(1, Number(data.effect?.remaining_sec || 1800));
          const effRadiusM = Number(data.effect?.radius_m) || 200;
          mapItemState.radiusExpandEffects.set(Number(spotId), {
            radius_m: effRadiusM,
            expires_at: data.effect?.expires_at || "",
            remaining_sec: remSec,
            expiresAtMs: Date.now() + remSec * 1000
          });

          // 同じポップアップ内で即時に状態を更新する
          renderPopupState();
          playKankoreSound("success");

          // 閉じているポップアップは開くときに最新状態で作り直すため、
          // ここで全スポット分を再構築しない（マップ軽量化）。
        } catch (err) {
          console.error("範囲拡大チケット使用エラー:", err);
          playKankoreSound("error");
          alert(localizeSpotName("範囲拡大チケットの使用に失敗しました"));
          useRangeBtn.disabled = false;
        }
      });
      ticketArea.appendChild(useRangeBtn);
      ticketArea.style.display = "flex";
    } else {
      ticketArea.style.display = "none";
    }

    // クイズボタン
    if (canChallenge) {
      quizButton.disabled = false;
      quizButton.style.background = "#2563eb";
      quizButton.style.color = "#ffffff";
      quizButton.style.cursor = "pointer";
      quizButton.textContent = "クイズへ進む";
      quizButton.onclick = () => navigateToQuiz(effectiveAllowedRadiusM, false);
    } else if (canPeek) {
      quizButton.disabled = false;
      quizButton.style.background = "#0284c7";
      quizButton.style.color = "#ffffff";
      quizButton.style.cursor = "pointer";
      quizButton.textContent = "おためしで見る";
      quizButton.onclick = () => navigateToQuiz(effectiveAllowedRadiusM, true);
    } else {
      quizButton.disabled = true;
      quizButton.style.background = "#cbd5e1";
      quizButton.style.color = "#64748b";
      quizButton.style.cursor = "not-allowed";
      quizButton.textContent = `半径${effectiveAllowedRadiusM}m以内で挑戦可能`;
      quizButton.onclick = null;
    }
  }

  renderPopupState();
  return popupContent;
}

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
// 1-2. DB由来スポットデータの管理 & ピン描画
// =====================================
let allSpots = [];
let spotsLoaded = false;
let spotsLoadPromise = null;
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

  syncSelectedLargePinOverlay(targetLatLng);
}

// 検索・選択した施設の「2倍ピン」を、マーカークラスタの外にも表示する。
// ルート表示で地図を引くと通常ピンはクラスタにまとめられて見えなくなるため、
// 大きいピンだけは常に見えるようにする（クリックは下の通常ピンに通す）。
let selectedLargePinOverlay = null;

function syncSelectedLargePinOverlay(targetLatLng = selectedLatLng) {
  if (!targetLatLng) {
    if (selectedLargePinOverlay) {
      map.removeLayer(selectedLargePinOverlay);
      selectedLargePinOverlay = null;
    }
    return;
  }

  const entry = spotMarkerEntries.find((e) =>
    e.marker && isSameSpotLatLng(e.marker.getLatLng(), targetLatLng)
  );
  const meta = entry?.marker?._pinMeta || {};
  const icon = meta.isAcquired
    ? getAcquiredBadgeIcon(meta.spotId, meta.spotName, true, meta.badgeImagePath || "")
    : defaultPinLargeIcon;

  if (!selectedLargePinOverlay) {
    selectedLargePinOverlay = L.marker(targetLatLng, {
      icon,
      interactive: false,
      keyboard: false,
      zIndexOffset: 2000
    }).addTo(map);
  } else {
    selectedLargePinOverlay.setLatLng(targetLatLng);
    selectedLargePinOverlay.setIcon(icon);
    if (!map.hasLayer(selectedLargePinOverlay)) {
      selectedLargePinOverlay.addTo(map);
    }
  }

  if (!meta.isAcquired) {
    requestAnimationFrame(() => forceMarkerDomSize(selectedLargePinOverlay, true));
    setTimeout(() => forceMarkerDomSize(selectedLargePinOverlay, true), 80);
  }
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

function refreshSpotPopupEntry(entry, userPos = currentUserPos) {
  if (!entry || !entry.marker || typeof entry.marker.setPopupContent !== "function") return;
  const popupEl = typeof entry.createPopupContent === "function"
    ? entry.createPopupContent(userPos)
    : buildSpotPopupElement({
        spotId: entry.spot.spot_id,
        name: entry.spot.name,
        lat: entry.spot.latitude,
        lng: entry.spot.longitude,
        allowedRadiusM: entry.allowedRadiusM,
        presetDistanceM: entry.presetDistanceM,
        userPos
      });
  entry.marker.setPopupContent(popupEl);
}

function refreshSpotPopups(userPos = null) {
  // 閉じているポップアップまで毎回作り直すと、スポット数に比例して
  // DOM生成が増える。表示中の1件だけ更新し、他は開くときに作る。
  if (!openPopupMarkerKey) return;
  const openEntry = spotMarkerEntries.find((e) => e.key === openPopupMarkerKey);
  if (!openEntry) return;
  refreshSpotPopupEntry(openEntry, userPos);
  // 開いているポップアップは setPopupContent で内容だけが差し替わり
  // popupopen が発火しないため、高さ変化後に画面内補正をかけ直す（Issue #404）。
  const openPopup =
    typeof openEntry.marker.getPopup === "function"
      ? openEntry.marker.getPopup()
      : null;
  if (openPopup) schedulePopupViewportFit(openPopup);
}

// =====================================
// 2. PHP API設定 & 現在地（GPS）追跡
// =====================================
const API_URL = "api/spots.php";
let markers;
try {
  markers = typeof L.markerClusterGroup === "function"
    ? L.markerClusterGroup({
        maxClusterRadius: 60,
        disableClusteringAtZoom: 16,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false
      }).addTo(map)
    : L.layerGroup().addTo(map);
} catch (e) {
  // markerClusterGroup の初期化で例外が出た場合も、初期化全体を止めずに
  // 通常レイヤーへフォールバックする（#554）
  console.warn("[kankore] markerClusterGroup fallback:", e);
  markers = L.layerGroup().addTo(map);
}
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
  // 閉じるボタンの読み上げ名を日本語にする（Issue #497）。Leaflet 既定は英語の
  // 「Close popup」で、支援技術の利用者にだけ英語で案内されてしまう。
  const popupElForA11y = e.popup && typeof e.popup.getElement === "function" ? e.popup.getElement() : null;
  const closeButtonEl = popupElForA11y ? popupElForA11y.querySelector(".leaflet-popup-close-button") : null;
  if (closeButtonEl) {
    closeButtonEl.setAttribute("aria-label", "ポップアップを閉じる");
    closeButtonEl.title = "ポップアップを閉じる";
  }
  const src = e.popup && e.popup._source;
  openPopupMarkerKey = src && src._pinMeta ? src._pinMeta.key : null;
  if (openPopupMarkerKey) {
    const openedEntry = spotMarkerEntries.find((entry) => entry.key === openPopupMarkerKey);
    refreshSpotPopupEntry(openedEntry, currentUserPos);
  }
  // 画面端のピンを開くとポップアップが検索パネルに重なり、スポット名が
  // 読めなくなることがある（Issue #270）。Leaflet の autoPan はパネルの
  // 占有領域を知らないため、表示後に実測で重なりを検出してずらす。
  ensurePopupClearOfSearchPanel(e.popup);
  // 検索直後はポップアップの上部が画面外にはみ出し、スポット名が見えない
  // ことがある（Issue #381）。検索パネルとの重なりだけでなく、画面
  // （ビューポート）の端からのはみ出しも実測して収め直す。ポップアップ内
  // の画像等の読み込みで高さが後から変わる場合に備え、少し遅れて再確認する。
  ensurePopupWithinViewport(e.popup);
  schedulePopupViewportFit(e.popup);
});

// ポップアップ表示後の画面内補正を複数回かけ直す（Issue #404）。
// 再検索や連打では、既に開いているポップアップの内容差し替えや遅れて
// 読み込まれる画像で高さが後から変わり、400ms時点の1回だけでは
// 補正が効かない経路が残っていたため、遅延を分けて再確認する。
function schedulePopupViewportFit(popup) {
  if (!popup) return;
  [400, 1000].forEach((delayMs) => {
    setTimeout(() => {
      if (typeof popup.isOpen === "function" && popup.isOpen()) {
        ensurePopupClearOfSearchPanel(popup);
        ensurePopupWithinViewport(popup);
      }
    }, delayMs);
  });
}

// ポップアップが画面の上下左右の端からはみ出していたら、はみ出した分だけ
// 地図をパンして全体が画面内に収まる位置へずらす（Issue #381）。
// panBy は地図をずらす操作で、表示物は逆方向へ動くため符号は逆になる。
function ensurePopupWithinViewport(popup) {
  if (!popup || typeof popup.getElement !== "function") return;
  requestAnimationFrame(() => {
    const popupEl = popup.getElement();
    if (!popupEl) return;
    const rect = popupEl.getBoundingClientRect();
    const margin = 8;
    // 上端の基準には固定ヘッダー（#top-app-header）の下端を含める。
    // ビューポート上端だけを基準にすると、ヘッダーの下にタイトルと
    // 閉じるボタンが潜ったまま「収まっている」と判定してしまう（Issue #404）。
    let topMargin = margin;
    const headerEl = document.getElementById("top-app-header");
    if (headerEl) {
      const headerRect = headerEl.getBoundingClientRect();
      if (headerRect.bottom > 0) topMargin = Math.max(topMargin, headerRect.bottom + margin);
    }
    let dx = 0;
    let dy = 0;
    if (rect.top < topMargin) dy = rect.top - topMargin;
    else if (rect.bottom > window.innerHeight - margin) dy = rect.bottom - (window.innerHeight - margin);
    if (rect.left < margin) dx = rect.left - margin;
    else if (rect.right > window.innerWidth - margin) dx = rect.right - (window.innerWidth - margin);
    if (dx !== 0 || dy !== 0) map.panBy([dx, dy], { animate: true });
  });
}

// ポップアップと検索パネルが重なっていたら、パネルと反対方向へ地図をパンして
// ポップアップ全体が見える位置へずらす。パネルが下配置（search-bottom）の
// ときは上方向へずらす。
function ensurePopupClearOfSearchPanel(popup) {
  if (!popup || typeof popup.getElement !== "function") return;
  requestAnimationFrame(() => {
    const popupEl = popup.getElement();
    const panelEl = document.querySelector(".search-panel");
    if (!popupEl || !panelEl) return;
    const popupRect = popupEl.getBoundingClientRect();
    const panelRect = panelEl.getBoundingClientRect();
    const overlaps =
      popupRect.top < panelRect.bottom &&
      popupRect.bottom > panelRect.top &&
      popupRect.left < panelRect.right &&
      popupRect.right > panelRect.left;
    if (!overlaps) return;
    const margin = 12;
    // パネルが画面の上半分にある場合はポップアップを下へ、下半分にある場合は上へ。
    // panBy は地図の中心をずらす操作で、表示物は逆方向へ動く。
    const panelInUpperHalf =
      panelRect.top + panelRect.height / 2 < window.innerHeight / 2;
    if (panelInUpperHalf) {
      const shiftDown = panelRect.bottom - popupRect.top + margin;
      if (shiftDown > 0) map.panBy([0, -shiftDown], { animate: true });
    } else {
      const shiftUp = popupRect.bottom - panelRect.top + margin;
      if (shiftUp > 0) map.panBy([0, shiftUp], { animate: true });
    }
  });
}
map.on("popupclose", () => {
  openPopupMarkerKey = null;
});

// Escでもポップアップを閉じられるようにする（Issue #497）。他のモーダルのEsc挙動
// （Issue #406）と揃える。入力欄にフォーカスがあるときは対象外にする。
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!document.querySelector(".leaflet-popup")) return;
  const target = event.target;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
  map.closePopup();
});

function openSpotMarkerPopup(marker, onShown = null) {
  if (!marker) return;
  const openAfterShown = () => {
    if (!markers.hasLayer(marker)) return;
    if (typeof onShown === "function") {
      onShown(marker);
    }
    marker.openPopup();
    // 既に同じポップアップが開いている再検索・再表示では popupopen が
    // 発火しないことがあるため、開いた直後にも明示的に補正を予約する（Issue #404）。
    const openedPopup = typeof marker.getPopup === "function" ? marker.getPopup() : null;
    if (openedPopup) schedulePopupViewportFit(openedPopup);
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
let locateErrorPermissionDismissed = false;
let userMarker = null;
let userRangeCircle = null;
let firstGpsFix = true;

const AVATAR_CANVAS_WIDTH = 192;
const AVATAR_CANVAS_HEIGHT = 256;
const AVATAR_ICON_WIDTH = 64.5;
const AVATAR_ICON_HEIGHT = 86;
const AVATAR_ICON_ANCHOR = [32, 81];
const AVATAR_POPUP_ANCHOR = [0, -81];
const AVATAR_TRANSPARENT_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const AVATAR_SECTOR_CENTERS = {
  back: 0,
  right: 90,
  front: 180,
  left: 270
};
const AVATAR_SECTOR_HYSTERESIS_DEG = 10;
const AVATAR_WALK_DISTANCE_M = 3;
const AVATAR_WALK_STOP_DELAY_MS = 2500;

function avatarScaleForZoom(zoom) {
  if (!Number.isFinite(zoom)) return 1;
  if (zoom <= 12) return 0.55;
  if (zoom <= 13) return 0.68;
  if (zoom <= 14) return 0.8;
  if (zoom <= 15) return 0.9;
  if (zoom <= 16) return 1;
  if (zoom <= 17) return 1.08;
  return 1.16;
}

function createDefaultAvatarLayers() {
  const defaultPartFrontPaths = [
    "assets/avatar_parts/bottoms_tabi_front.png",
    "assets/avatar_parts/shoes_tabi_front.png",
    "assets/avatar_parts/tops_tabi_front.png",
    "assets/avatar_parts/acc_backpack_front.png"
  ];
  return {
    front: ["assets/avatar_parts/base_front.png", ...defaultPartFrontPaths],
    right: ["assets/avatar_parts/base_right.png", ...defaultPartFrontPaths],
    back: ["assets/avatar_parts/base_back.png", ...defaultPartFrontPaths],
    left: ["assets/avatar_parts/base_left.png", ...defaultPartFrontPaths]
  };
}

const userAvatarState = {
  loaded: false,
  name: "",
  level: null,
  layers: createDefaultAvatarLayers(),
  currentSector: "front",
  hasHeadingSector: false,
  compositeCache: {
    front: null,
    right: null,
    back: null,
    left: null
  },
  compositePromises: {
    front: null,
    right: null,
    back: null,
    left: null
  },
  compositeVersion: 0,
  isWalking: false,
  walkTimerId: null,
  zoomScale: 1
};

let headingListenerActive = false;
let headingEventName = null;
let headingPermissionDenied = false;
let headingPermissionRequesting = false;
let headingPausedByVisibility = false;
let headingVecX = null;
let headingVecY = null;
let displayedHeadingDeg = null;

function resolveAvatarImageUrl(imagePath = "") {
  if (typeof imagePath === "string" && imagePath.trim() !== "") {
    return imagePath.trim().replace(/^\/+/, "");
  }
  return "";
}

function escapeAvatarAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getUserMarkerPopupText() {
  if (userAvatarState.loaded && userAvatarState.level !== null && userAvatarState.name) {
    return `Lv${userAvatarState.level} ${userAvatarState.name}`;
  }
  return "あなたの現在地";
}

function resetAvatarCompositeCache() {
  userAvatarState.compositeVersion += 1;
  userAvatarState.compositeCache = {
    front: null,
    right: null,
    back: null,
    left: null
  };
  userAvatarState.compositePromises = {
    front: null,
    right: null,
    back: null,
    left: null
  };
}

function loadAvatarLayerImage(src) {
  return new Promise((resolve) => {
    const resolvedSrc = resolveAvatarImageUrl(src);
    if (!resolvedSrc) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = resolvedSrc;
  });
}

function composeAvatarSectorDataUrl(sector) {
  const safeSector = Object.prototype.hasOwnProperty.call(AVATAR_SECTOR_CENTERS, sector)
    ? sector
    : "front";

  if (userAvatarState.compositeCache[safeSector]) {
    return Promise.resolve(userAvatarState.compositeCache[safeSector]);
  }
  if (userAvatarState.compositePromises[safeSector]) {
    return userAvatarState.compositePromises[safeSector];
  }

  const version = userAvatarState.compositeVersion;
  const rawLayers = Array.isArray(userAvatarState.layers?.[safeSector])
    ? userAvatarState.layers[safeSector]
    : (Array.isArray(userAvatarState.layers?.front) ? userAvatarState.layers.front : []);

  const promise = Promise.all(rawLayers.map((path) => loadAvatarLayerImage(path)))
    .then((loadedImages) => {
      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_CANVAS_WIDTH;
      canvas.height = AVATAR_CANVAS_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        loadedImages.forEach((img) => {
          if (!img) return;
          try {
            ctx.drawImage(img, 0, 0, AVATAR_CANVAS_WIDTH, AVATAR_CANVAS_HEIGHT);
          } catch (_) {
            // 読み込み失敗レイヤーはスキップして続行
          }
        });
      }
      const dataUrl = canvas.toDataURL("image/png");
      if (version === userAvatarState.compositeVersion) {
        userAvatarState.compositeCache[safeSector] = dataUrl;
        userAvatarState.compositePromises[safeSector] = null;
      }
      return dataUrl;
    })
    .catch(() => {
      if (version === userAvatarState.compositeVersion) {
        userAvatarState.compositePromises[safeSector] = null;
      }
      return AVATAR_TRANSPARENT_PIXEL;
    });

  userAvatarState.compositePromises[safeSector] = promise;
  return promise;
}

function createUserAvatarIcon(dataUrl = null) {
  const sector = userAvatarState.currentSector || "front";
  const resolvedUrl = dataUrl || userAvatarState.compositeCache[sector] || AVATAR_TRANSPARENT_PIXEL;
  const safeSrc = escapeAvatarAttr(resolvedUrl);
  const walkingClass = userAvatarState.isWalking ? " avatar-walking" : "";
  return L.divIcon({
    className: "user-avatar-marker-icon",
    html: `<div class="user-avatar-marker${walkingClass}"><div class="user-avatar-scale" style="--avatar-scale:${userAvatarState.zoomScale}"><div class="user-avatar-shadow"></div><div class="user-avatar-tilt"><img class="user-avatar-img" src="${safeSrc}" alt=""></div></div></div>`,
    iconSize: [AVATAR_ICON_WIDTH, AVATAR_ICON_HEIGHT],
    iconAnchor: AVATAR_ICON_ANCHOR,
    popupAnchor: AVATAR_POPUP_ANCHOR
  });
}

function createUserMarkerPopupNode() {
  const span = document.createElement("span");
  span.textContent = getUserMarkerPopupText();
  return span;
}

function applyAvatarWalkingClass() {
  if (!userMarker) return;
  const markerEl = userMarker.getElement();
  if (!markerEl) return;
  const avatarEl = markerEl.querySelector(".user-avatar-marker");
  if (!avatarEl) return;
  avatarEl.classList.toggle("avatar-walking", userAvatarState.isWalking);
}

let avatarZoomListenerRegistered = false;

function updateAvatarZoomScale() {
  if (typeof map === "undefined" || !map || typeof map.getZoom !== "function") return;
  const next = avatarScaleForZoom(map.getZoom());
  userAvatarState.zoomScale = next;
  if (!userMarker) return;
  const markerEl = userMarker.getElement();
  if (!markerEl) return;
  const scaleEl = markerEl.querySelector(".user-avatar-scale");
  if (scaleEl) scaleEl.style.setProperty("--avatar-scale", String(next));
}

function ensureAvatarZoomListener() {
  if (avatarZoomListenerRegistered) return;
  if (typeof map === "undefined" || !map || typeof map.on !== "function") return;
  avatarZoomListenerRegistered = true;
  map.on("zoomend", updateAvatarZoomScale);
}

function triggerUserAvatarWalking() {
  userAvatarState.isWalking = true;
  applyAvatarWalkingClass();

  if (userAvatarState.walkTimerId !== null) {
    clearTimeout(userAvatarState.walkTimerId);
  }
  userAvatarState.walkTimerId = setTimeout(() => {
    userAvatarState.walkTimerId = null;
    userAvatarState.isWalking = false;
    applyAvatarWalkingClass();
  }, AVATAR_WALK_STOP_DELAY_MS);
}

function resolveAvatarSector(headingDeg, currentSector) {
  if (headingDeg === null || !Number.isFinite(headingDeg)) {
    return "front";
  }
  const normalized = ((headingDeg % 360) + 360) % 360;
  if (currentSector && Object.prototype.hasOwnProperty.call(AVATAR_SECTOR_CENTERS, currentSector)) {
    const center = AVATAR_SECTOR_CENTERS[currentSector];
    if (shortestAngleDiffDeg(normalized, center) <= 45 + AVATAR_SECTOR_HYSTERESIS_DEG) {
      return currentSector;
    }
  }
  if (normalized >= 315 || normalized < 45) return "back";
  if (normalized >= 45 && normalized < 135) return "right";
  if (normalized >= 135 && normalized < 225) return "front";
  return "left";
}

function updateUserAvatarMarkerForSector(sector, forceRecompose = false) {
  if (!userMarker) return;
  const safeSector = Object.prototype.hasOwnProperty.call(AVATAR_SECTOR_CENTERS, sector)
    ? sector
    : "front";
  const version = userAvatarState.compositeVersion;

  if (!forceRecompose && userAvatarState.compositeCache[safeSector]) {
    userMarker.setIcon(createUserAvatarIcon(userAvatarState.compositeCache[safeSector]));
    applyAvatarWalkingClass();
    return;
  }

  composeAvatarSectorDataUrl(safeSector).then((dataUrl) => {
    if (!userMarker) return;
    if (version !== userAvatarState.compositeVersion) return;
    if (userAvatarState.currentSector !== safeSector) return;
    userMarker.setIcon(createUserAvatarIcon(dataUrl));
    applyAvatarWalkingClass();
  });
}

function applyUserAvatarRotation() {
  const hasHeading = displayedHeadingDeg !== null && Number.isFinite(displayedHeadingDeg);
  const nextSector = resolveAvatarSector(
    displayedHeadingDeg,
    userAvatarState.hasHeadingSector ? userAvatarState.currentSector : null
  );
  userAvatarState.hasHeadingSector = hasHeading;

  const sectorChanged = nextSector !== userAvatarState.currentSector;
  if (sectorChanged) {
    userAvatarState.currentSector = nextSector;
    updateUserAvatarMarkerForSector(nextSector);
    return;
  }

  if (userMarker && !userAvatarState.compositeCache[nextSector]) {
    updateUserAvatarMarkerForSector(nextSector);
  }
}

function refreshUserAvatarMarker() {
  if (!userMarker) return;
  userMarker.setPopupContent(createUserMarkerPopupNode());
  updateUserAvatarMarkerForSector(userAvatarState.currentSector || "front", true);
}

function normalizeStateLayers(layers) {
  const fallback = createDefaultAvatarLayers();
  if (!layers || typeof layers !== "object") {
    return fallback;
  }
  const normalizeDir = (dir) => {
    const arr = Array.isArray(layers[dir]) ? layers[dir] : null;
    if (!arr || arr.length === 0) return fallback[dir];
    return arr
      .map((item) => resolveAvatarImageUrl(item))
      .filter((item) => item !== "");
  };
  return {
    front: normalizeDir("front"),
    right: normalizeDir("right"),
    back: normalizeDir("back"),
    left: normalizeDir("left")
  };
}

async function loadUserAvatarProfile() {
  try {
    const res = await fetch("api/avatar/state.php", {
      credentials: "include",
      cache: "no-store"
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.status === "success" && data?.logged_in) {
      const levelNum = Number(data.level);
      userAvatarState.loaded = true;
      userAvatarState.name = typeof data?.display_name === "string" && data.display_name.trim() !== ""
        ? data.display_name.trim()
        : "たびびと";
      userAvatarState.level = Number.isFinite(levelNum) && levelNum >= 1 ? Math.floor(levelNum) : 1;
      userAvatarState.layers = normalizeStateLayers(data.layers);
    } else {
      userAvatarState.loaded = false;
      userAvatarState.name = "";
      userAvatarState.level = null;
      userAvatarState.layers = createDefaultAvatarLayers();
    }
    resetAvatarCompositeCache();
    refreshUserAvatarMarker();
  } catch (err) {
    console.warn("アバター情報取得スキップ:", err);
  }
}

function shortestAngleDiffDeg(a, b) {
  return Math.abs((((a - b) + 540) % 360) - 180);
}

function handleDeviceOrientation(event) {
  let rawHeading = null;
  if (typeof event.webkitCompassHeading === "number" && Number.isFinite(event.webkitCompassHeading)) {
    rawHeading = ((event.webkitCompassHeading % 360) + 360) % 360;
  } else if (typeof event.alpha === "number" && Number.isFinite(event.alpha)) {
    rawHeading = (((360 - event.alpha) % 360) + 360) % 360;
  }
  if (rawHeading === null) return;

  const rad = (rawHeading * Math.PI) / 180;
  const nx = Math.sin(rad);
  const ny = Math.cos(rad);

  if (headingVecX === null || headingVecY === null) {
    headingVecX = nx;
    headingVecY = ny;
  } else {
    const wx = headingVecX * 0.75 + nx * 0.25;
    const wy = headingVecY * 0.75 + ny * 0.25;
    const norm = Math.hypot(wx, wy);
    if (norm > 1e-6) {
      headingVecX = wx / norm;
      headingVecY = wy / norm;
    } else {
      headingVecX = nx;
      headingVecY = ny;
    }
  }

  const smoothedDeg = ((Math.atan2(headingVecX, headingVecY) * 180) / Math.PI + 360) % 360;
  if (displayedHeadingDeg !== null && shortestAngleDiffDeg(smoothedDeg, displayedHeadingDeg) < 2) {
    return;
  }
  displayedHeadingDeg = smoothedDeg;
  applyUserAvatarRotation();
}

function startDeviceHeadingListener() {
  if (headingListenerActive) return;
  const eventName = "ondeviceorientationabsolute" in window
    ? "deviceorientationabsolute"
    : "deviceorientation";
  window.addEventListener(eventName, handleDeviceOrientation);
  headingListenerActive = true;
  headingEventName = eventName;
}

function stopDeviceHeadingListener() {
  if (!headingListenerActive || !headingEventName) return;
  window.removeEventListener(headingEventName, handleDeviceOrientation);
  headingListenerActive = false;
  headingEventName = null;
}

function tryEnableDeviceHeading() {
  if (headingListenerActive || headingPermissionDenied || headingPermissionRequesting) {
    return;
  }
  if (
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof DeviceOrientationEvent.requestPermission === "function"
  ) {
    headingPermissionRequesting = true;
    try {
      DeviceOrientationEvent.requestPermission()
        .then((state) => {
          headingPermissionRequesting = false;
          if (state === "granted") {
            startDeviceHeadingListener();
          } else {
            headingPermissionDenied = true;
          }
        })
        .catch(() => {
          headingPermissionRequesting = false;
          headingPermissionDenied = true;
        });
    } catch (_) {
      headingPermissionRequesting = false;
      headingPermissionDenied = true;
    }
    return;
  }
  if ("DeviceOrientationEvent" in window) {
    startDeviceHeadingListener();
  }
}

window.addEventListener("pagehide", () => {
  headingPausedByVisibility = false;
  stopDeviceHeadingListener();
});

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

const GPS_HEAVY_UI_MIN_INTERVAL_MS = 2000;
const GPS_HEAVY_UI_MIN_MOVE_M = 3;
let lastGpsHeavyUiAt = 0;
let lastGpsHeavyUiPos = null;
let gpsHeavyUiTimerId = null;

function runGpsHeavyUiUpdate() {
  lastGpsHeavyUiAt = Date.now();
  lastGpsHeavyUiPos = currentUserPos ? { ...currentUserPos } : null;
  refreshSpotPopups(currentUserPos);
  updateRouteSearchButtons();
  maybeRefreshRouteForMovedUser();
  updateNearbySpotsList(spotMarkerEntries);
  updateChallengeableSpotDock();
}

function scheduleGpsHeavyUiUpdate(force = false) {
  const now = Date.now();
  const movedMeters = lastGpsHeavyUiPos && currentUserPos
    ? getDistanceMeters(
        lastGpsHeavyUiPos.lat,
        lastGpsHeavyUiPos.lng,
        currentUserPos.lat,
        currentUserPos.lng
      )
    : Infinity;

  if (
    force ||
    !lastGpsHeavyUiPos ||
    now - lastGpsHeavyUiAt >= GPS_HEAVY_UI_MIN_INTERVAL_MS ||
    movedMeters >= GPS_HEAVY_UI_MIN_MOVE_M
  ) {
    if (gpsHeavyUiTimerId !== null) {
      clearTimeout(gpsHeavyUiTimerId);
      gpsHeavyUiTimerId = null;
    }
    runGpsHeavyUiUpdate();
    return;
  }

  // 止まった直後でも圏内判定や距離表示が古いままにならないよう、
  // 最後に必ず1回だけ追いつかせる。
  if (gpsHeavyUiTimerId === null) {
    const waitMs = Math.max(0, GPS_HEAVY_UI_MIN_INTERVAL_MS - (now - lastGpsHeavyUiAt));
    gpsHeavyUiTimerId = setTimeout(() => {
      gpsHeavyUiTimerId = null;
      runGpsHeavyUiUpdate();
    }, waitMs);
  }
}

function updateUserLocation(lat, lng, centerMap = false) {
  ensureAvatarZoomListener();
  updateAvatarZoomScale();
  const prevUserPos = currentUserPos;
  currentUserPos = { lat, lng };
  hideLocateError();
  gpsStatusMessage = null;
  gpsPermissionDenied = false;
  locateErrorPermissionDismissed = false;

  if (!userMarker) {
    userMarker = L.marker([lat, lng], {
      icon: createUserAvatarIcon(),
      zIndexOffset: 1000
    }).addTo(map).bindPopup(createUserMarkerPopupNode());
    applyUserAvatarRotation();

    userRangeCircle = L.circle([lat, lng], {
      radius: DEFAULT_ALLOWED_RADIUS_M,
      color: "#3b82f6",
      weight: 1,
      opacity: 0.55,
      fillColor: "#60a5fa",
      fillOpacity: 0.07
    });
    if (isRadius50mEnabled) {
      userRangeCircle.addTo(map);
    }
  } else {
    userMarker.setLatLng([lat, lng]);
    applyUserAvatarRotation();
    userRangeCircle.setLatLng([lat, lng]);
    userRangeCircle.setRadius(DEFAULT_ALLOWED_RADIUS_M);
    if (isRadius50mEnabled && !map.hasLayer(userRangeCircle)) {
      userRangeCircle.addTo(map);
    } else if (!isRadius50mEnabled && map.hasLayer(userRangeCircle)) {
      map.removeLayer(userRangeCircle);
    }
  }

  if (prevUserPos) {
    const movedMeters = getDistanceMeters(prevUserPos.lat, prevUserPos.lng, lat, lng);
    if (Number.isFinite(movedMeters) && movedMeters >= AVATAR_WALK_DISTANCE_M) {
      triggerUserAvatarWalking();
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
  gpsRouteUnavailable = false;
  // 現在地マーカー自体は毎回動かし、ポップアップ・一覧・ドックなど
  // 重いUI更新だけを間引く。
  scheduleGpsHeavyUiUpdate(centerMap);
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
      gpsRouteUnavailable = true;
      updateRouteSearchButtons();
      if (
        err.code === 1 &&
        !locateErrorPermissionDismissed &&
        !(locateError && locateError.style.display === "block")
      ) {
        // ポップアップが案内する専用バナーを、起動時のwatchPosition経路でも
        // 表示する（Issue #431）。繰り返し発火では表示中なら再表示せず、
        // ユーザーが×で閉じた後は再表示しない。
        showLocateError(err);
      }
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
  playKankoreSound("error");
  const messages = {
    1: "位置情報の利用が許可されていません。",
    2: "現在地を特定できませんでした。",
    3: "現在地の取得がタイムアウトしました。"
  };
  const message = messages[err.code] || "現在地の取得に失敗しました。";
  if (status) {
    // 未許可時の許可手順と再取得ボタンは専用バナー（#locate-error）だけに
    // 表示する。ステータス欄にも出すと手順とボタンが2組並んで迷うため、
    // ここには短い失敗メッセージだけを残す（Issue #310。#200/#222の統合）
    status.textContent = message;
  }
  if (!locateError) return;
  locateError.textContent = "";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "locate-error-close";
  closeButton.setAttribute("aria-label", "案内を閉じる");
  closeButton.textContent = "×";
  closeButton.addEventListener("click", () => {
    if (err.code === 1) locateErrorPermissionDismissed = true;
    hideLocateError();
  });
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
      gpsRouteUnavailable = true;
      updateRouteSearchButtons();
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
    tryEnableDeviceHeading();
    cancelInitialView();
    requestCurrentLocation(true);
  });
}

const zoomInBtn = document.getElementById("zoom-in-btn");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const navResetBtn = document.getElementById("nav-reset-btn");
function is3DActive() {
  return Boolean(window.__kuroMap3D && window.__kuroMap3D.isActive());
}
if (zoomInBtn) {
  zoomInBtn.addEventListener("click", () => {
    if (is3DActive()) window.__kuroMap3D.zoomIn();
    else map.zoomIn();
  });
}
if (zoomOutBtn) {
  zoomOutBtn.addEventListener("click", () => {
    if (is3DActive()) window.__kuroMap3D.zoomOut();
    else map.zoomOut();
  });
}
if (navResetBtn) {
  navResetBtn.addEventListener("click", () => {
    if (is3DActive()) window.__kuroMap3D.resetView();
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

    const createPopupContent = (userPos = currentUserPos) => buildSpotPopupElement({
      spotId: spot.spot_id,
      name: spot.name,
      lat: spot.latitude,
      lng: spot.longitude,
      allowedRadiusM,
      presetDistanceM,
      userPos
    });

    // ポップアップDOMは開くときに作る。全スポット分を先に作らない。
    marker.bindPopup(() => createPopupContent(), {
      maxWidth: 400,
      closeButton: true,
      closeOnEscapeKey: true,
      autoPan: true,
      autoPanPadding: L.point(20, 20)
    });

    newMarkers.push(marker);

    if (!isAcquired && isMatched) {
      requestAnimationFrame(() => forceMarkerDomSize(marker, true));
    }

    const entry = { spot, allowedRadiusM, presetDistanceM, marker, key, createPopupContent };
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
    // スポット一覧はページ表示中に大きく変わらないため、初回だけ取得する。
    // 検索・絞り込み・地図移動ではキャッシュを使って再描画だけ行う。
    if (!spotsLoaded) {
      if (!spotsLoadPromise) {
        spotsLoadPromise = (async () => {
          const response = await fetch(`${API_URL}?${params.toString()}`, { credentials: "include", cache: "no-store" });
          if (!response.ok) return null;
          const data = await response.json();
          return Array.isArray(data.spots) ? data.spots : null;
        })();
      }
      try {
        const loadedSpots = await spotsLoadPromise;
        if (thisRequest !== requestNumber) return;
        if (Array.isArray(loadedSpots)) {
          fetchedApiSpots = loadedSpots;
          allSpots = loadedSpots;
          spotsLoaded = true;
        }
      } catch (error) {
        if (thisRequest !== requestNumber) return;
        console.error("API取得エラー:", error);
      } finally {
        if (!spotsLoaded) spotsLoadPromise = null;
      }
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

  // 前回の検索で引いたルートも消す
  clearRoute();

  // カテゴリ絞り込みが有効な場合の0件は、キーワード自体が未登録なのではなく
  // 「そのカテゴリ内には一致がない」だけの可能性がある（Issue #269）。
  // この場合は検索語を消さず、地図も絞り込み表示のまま維持し、文言で原因を伝える。
  const isCategoryFilteredZero = activeAreaFilter !== "all";

  if (!isCategoryFilteredZero) {
    // 検索キーワードを解除
    if (keyword) {
      keyword.value = "";
    }
  }

  // 通常のピン表示に戻す（絞り込み有効時は renderSpots 側でカテゴリ外を除外する）
  renderSpots(activeSpots, null);

  if (!isCategoryFilteredZero) {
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
  }

  // 通常の近くのスポット一覧を再表示
  updateNearbySpotsList(spotMarkerEntries);

  // 通常表示のサイズに戻す
  applyPinSizeToAllMarkers(null);

  // ステータス表示（検索語を含む0件メッセージを保持し、通常表示への
  // 復帰後に再描画されても上書きされずに残るようにする）
  searchNoResultMessage = isCategoryFilteredZero
    ? `選択中のカテゴリ「${activeAreaFilter}」には「${rawKeyword}」に一致するスポットがありません`
    : `「${rawKeyword}」に一致するスポットは見つかりませんでした`;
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
        // 検索でヒットした施設のピンを即座に2倍サイズにする
        applyPinSizeToAllMarkers(selectedLatLng);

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

        // Googleマップのように、検索でヒットした施設へのルートを自動で引き、
        // ルート上に徒歩・自転車の時間を表示する（GPSがONの場合のみ）
        if (isGpsOnForRoute()) {
          const targetEntry = matchedEntries[0];
          searchRouteToSpot(
            {
              name: targetEntry.spot.name,
              lat: Number(targetEntry.spot.latitude),
              lng: Number(targetEntry.spot.longitude)
            },
            "foot",
            { fitBounds: true, silent: true }
          );
        }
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

    if (pendingKankouJump && pendingKankouJump.focus && !pendingKankouJump.applied) {
      focusKankouTargetSpot();
    }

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
    if (thisRequest === requestNumber) {
      // 検索完了時も一律に有効化せず、入力の有無で状態をそろえる（Issue #201）
      updateSearchButtonState();
    }
    // 再描画でポップアップが閉じた場合のみ、同じスポットで開き直す
    // （検索で別スポットのポップアップが開いている場合はそちらを優先する）
    // 検索クリア後に開き直さないための抑制は、クリア操作側が
    // suppressNextPopupRestore を立てて明示する（Issue #331）。
    // 以前はここで「検索欄が空なら復元しない」としていたため、検索を使わず
    // ドック等から開いたポップアップ（検索欄は空）が、地図移動に伴う
    // 再描画のたびに復元されず自動で閉じてしまっていた。
    if (
      thisRequest === requestNumber &&
      popupKeyToRestore &&
      !suppressPopupRestore &&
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
  // 地図を動かしただけではスポット再取得もピン再構築もしない。
  // GPS未取得時に地図中心基準で並ぶ「近くのスポット」だけ更新する。
  moveTimer = setTimeout(() => updateNearbySpotsList(spotMarkerEntries), 350);
});

async function loadPlayerHud() {
  const hud = document.getElementById("player-hud");
  if (!hud) return;
  try {
    const res = await fetch("api/profile_summary.php", { credentials: "include", cache: "no-store" });
    if (!res.ok) { hud.style.display = "none"; return; }
    const data = await res.json();
    if (!data || data.status !== "success") { hud.style.display = "none"; return; }
    hud.style.display = "";
    const levelEl = document.getElementById("hud-level");
    if (levelEl) levelEl.textContent = `Lv ${data.level}`;
    const base = Number(data.level_xp_base) || 0;
    const total = Number(data.xp_total) || 0;
    const next = data.next_level_xp == null ? null : Number(data.next_level_xp);
    const pct = next === null ? 100 : Math.max(0, Math.min(100, ((total - base) / Math.max(1, next - base)) * 100));
    const barEl = document.getElementById("hud-xp-bar");
    if (barEl) barEl.style.width = `${pct}%`;
    const textEl = document.getElementById("hud-xp-text");
    if (textEl) textEl.textContent = next === null ? `${total.toLocaleString()} XP` : `あと ${Number(data.xp_to_next || 0).toLocaleString()} XP`;
    const coinsEl = document.getElementById("hud-coins-value");
    if (coinsEl) coinsEl.textContent = Number(data.coin_balance || 0).toLocaleString();
  } catch (error) {
    hud.style.display = "none";
  }
}

function hideMapPageLoading() {
  const el = document.getElementById("pageLoading");
  if (el) el.classList.add("is-hidden");
}

try {
  renderAreaFilterChips();
} catch (error) {
  console.error('[kankore-client-error] renderAreaFilterChips failed', error);
}
// 初期読み込み表示（Issue #372）は、スポット取得とプレイヤー情報取得が
// 成否にかかわらず終わったら必ず消す。長時間化した場合の保険として
// 20秒でも消し、以降の案内は既存のステータス表示に任せる。
Promise.allSettled([loadPlaces(false), loadPlayerHud()]).finally(hideMapPageLoading);
setTimeout(hideMapPageLoading, 20000);
loadAcquiredSpotIds();
loadUserAvatarProfile();
loadMapItemState();
initAdminRadiusToggle();

// 別端末（スマホ・PC）でクイズクリア後、この画面へ戻った瞬間に最新バッジへ自動同期
window.addEventListener("pageshow", () => {
  loadAcquiredSpotIds();
  loadUserAvatarProfile();
  loadPlayerHud();
  loadMapItemState();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    loadAcquiredSpotIds();
    loadUserAvatarProfile();
    loadPlayerHud();
    loadMapItemState();
    if (headingPausedByVisibility) {
      headingPausedByVisibility = false;
      startDeviceHeadingListener();
    }
  } else if (document.visibilityState === "hidden") {
    if (headingListenerActive) {
      headingPausedByVisibility = true;
      stopDeviceHeadingListener();
    }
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

  // 件数制限なしで全部出す
  const topItems = items;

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
    if (allEntries.length === 0) {
        dock.style.display = "none";
        return;
    }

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

    const nextInRangeSpotIds = new Set(
        spots
            .map(({ entry }) => String(entry.spot?.spot_id ?? entry.key ?? ""))
            .filter(Boolean)
    );
    const enteredChallengeableRange = [...nextInRangeSpotIds].some(
        (spotId) => !challengeableSpotIdsInRange.has(spotId)
    );
    challengeableSpotIdsInRange.clear();
    nextInRangeSpotIds.forEach((spotId) => challengeableSpotIdsInRange.add(spotId));
    if (enteredChallengeableRange) {
        playKankoreSound("inRange");
    }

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

      // 検索で引いたルートと時間ラベルも消す
      clearRoute();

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
    try {
      syncLargePinTooltips(targetLatLng);
    } catch (error) {
      console.warn("ピン吹き出しの同期に失敗しました:", error);
    }
  };

  const originalRenderSpots = renderSpots;
  renderSpots = function (spots = [], highlightedKeys = null) {
    const result = originalRenderSpots(spots, highlightedKeys);
    try {
      syncLargePinTooltips(selectedLatLng);
    } catch (error) {
      console.warn("ピン吹き出しの同期に失敗しました:", error);
    }
    return result;
  };

  setTimeout(() => {
    try {
      syncLargePinTooltips(selectedLatLng);
    } catch (error) {
      console.warn("ピン吹き出しの同期に失敗しました:", error);
    }
  }, 200);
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
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    z-index: 500;
    display: none;
    background: #dbeafe;
  `;

  // 3D表示領域を2Dマップ（#map）と全く同じ位置・大きさに合わせる。
  // 親要素いっぱいに広げるとHUD分だけずれて、上側が途切れたり
  // 下側に空白の帯が出たりするため（#574）。
  function fitMap3DElement() {
    // offsetTopは基準になる親が環境で変わるため、画面上の実位置の差で合わせる
    // 2Dと同じく、HUD・検索パネルの下まで含めた表示領域いっぱいに広げる
    const parentRect = parent.getBoundingClientRect();
    map3DElement.style.top = "0px";
    map3DElement.style.left = "0px";
    map3DElement.style.width = parentRect.width + "px";
    map3DElement.style.height = parentRect.height + "px";
    if (typeof map3D !== "undefined" && map3D) map3D.resize();
  }
  fitMap3DElement();

  mapElement.insertAdjacentElement("afterend", map3DElement);

  // 表示領域のサイズが変わったら3Dキャンバスも追従させる。
  // これがないと、切替直後やHUD等の高さ変化でキャンバスだけ古い高さのまま残り、
  // マップの下側が背景色の帯になって地図が表示されないことがある（#574）。
  if (typeof ResizeObserver === "function") {
    let resizeRaf = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (!is3D || !map3D) return;
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        fitMap3DElement();
        if (is3D && map3D) map3D.resize();
      });
    });
    resizeObserver.observe(mapElement);
    resizeObserver.observe(parent);
  }

  // ---------------------------------
  // MapLibre 読み込み
  // ---------------------------------
  function loadMapLibre() {
    if (window.KankoreBaseMap) return window.KankoreBaseMap.loadMapLibre();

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
      const custom = window.KankoreCustomStyle;
      const baseStyle = await custom?.ready();

      const center = map.getCenter();
      const zoom = map.getZoom();

      map3D = new maplibregl.Map({

        container: map3DElement,

        style: baseStyle ? custom.getGradedStyle() : "https://tiles.openfreemap.org/styles/liberty",

        center: [center.lng, center.lat],

        zoom: zoom,

        pitch: 55,

        bearing: -20,

        maxPitch: 85,

        attributionControl: true

      });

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

                "fill-extrusion-color": baseStyle ? custom.gradeColorFor("#b8c3d1") : "#b8c3d1",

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

        if (baseStyle) {
          const unsubscribe = custom.onBlendChange(() => {
            for (const { id, paint } of custom.getGradedStyle().layers) {
              if (!paint || !map3D.getLayer(id)) continue;
              for (const key of Object.keys(paint)) {
                if (key.includes("color") || (id === "natural_earth" && key === "raster-opacity")) {
                  map3D.setPaintProperty(id, key, paint[key]);
                }
              }
            }
            if (map3D.getLayer("custom-3d-buildings")) {
              map3D.setPaintProperty("custom-3d-buildings", "fill-extrusion-color", custom.gradeColorFor("#b8c3d1"));
            }
          });
          map3D.once("remove", unsubscribe);
        }
      });

      map3D.on("error", event => {
        console.warn("3Dマップエラー:", event.error);
      });

      map3D.on("zoomend", () => {
        try {
          sync3DUserMarkerVisual();
        } catch (error) {
          console.warn("3Dアバター表示の同期に失敗しました:", error);
        }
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

let map3DUserMarkerIsAvatar = false;

function create3DUserMarkerElement() {
  const element = document.createElement("div");
  element.className = "user-avatar-marker user-avatar-marker-3d";

  const scaleEl = document.createElement("div");
  scaleEl.className = "user-avatar-scale";
  scaleEl.style.setProperty("--avatar-scale", "1");

  const shadow = document.createElement("div");
  shadow.className = "user-avatar-shadow";

  const tilt = document.createElement("div");
  tilt.className = "user-avatar-tilt";
  const img = document.createElement("img");
  img.className = "user-avatar-img";
  img.alt = "";
  tilt.appendChild(img);

  const dot = document.createElement("div");
  dot.className = "user-location-dot";

  scaleEl.appendChild(shadow);
  scaleEl.appendChild(tilt);
  scaleEl.appendChild(dot);
  element.appendChild(scaleEl);
  return element;
}

function set3DUserMarkerFallback(element) {
  element.classList.add("is-fallback");
  map3DUserMarkerIsAvatar = false;
}

function sync3DUserMarkerVisual() {
  if (!map3DUserMarker) return;
  const element = map3DUserMarker.getElement();
  if (!element) return;

  const scaleEl = element.querySelector(".user-avatar-scale");
  if (scaleEl && map3D && typeof map3D.getZoom === "function") {
    scaleEl.style.setProperty("--avatar-scale", String(avatarScaleForZoom(map3D.getZoom())));
  }

  element.classList.toggle("avatar-walking", userAvatarState.isWalking);

  const img = element.querySelector(".user-avatar-img");
  if (!img) return;
  const sector = userAvatarState.currentSector || "front";
  const applyUrl = (url) => {
    if (!url || url === AVATAR_TRANSPARENT_PIXEL) {
      set3DUserMarkerFallback(element);
      return;
    }
    element.classList.remove("is-fallback");
    map3DUserMarkerIsAvatar = true;
    if (img.getAttribute("src") !== url) {
      img.src = url;
    }
  };
  const cached = userAvatarState.compositeCache[sector];
  if (cached) {
    applyUrl(cached);
  } else {
    composeAvatarSectorDataUrl(sector).then(applyUrl).catch(() => set3DUserMarkerFallback(element));
  }
}

// 現在地を3Dマップに反映
function sync3DUserLocation() {

  if (!map3D || !map3D.loaded() || !currentUserPos) return;

  const lat = currentUserPos.lat;
  const lng = currentUserPos.lng;

  // 現在地マーカー
  if (!map3DUserMarker) {
    const element = create3DUserMarkerElement();
    map3DUserMarker = new maplibregl.Marker({
      element: element,
      anchor: "bottom",
      offset: [0, 5]
    })
      .setLngLat([lng, lat])
      .addTo(map3D);
  } else {
    map3DUserMarker.setLngLat([lng, lat]);
  }
  sync3DUserMarkerVisual();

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
        "fill-opacity": 0.08
      }
    });

    map3D.addLayer({
      id: "user-range-50m-line",
      type: "line",
      source: "user-range-50m",
      paint: {
        "line-color": "#2563eb",
        "line-width": 1.5,
        "line-opacity": 0.6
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



// ルートを3Dマップにも同期する
let map3DRouteLabelMarker = null;

function sync3DRoute(fitBounds = false) {
  if (!map3D) return;

  if (typeof map3D.isStyleLoaded === "function" && !map3D.isStyleLoaded()) {
    map3D.once("load", () => sync3DRoute(fitBounds));
    return;
  }

  const geojson = typeof window.getActiveRouteGeoJSON === "function"
    ? window.getActiveRouteGeoJSON()
    : null;
  const emptyGeoJSON = { type: "FeatureCollection", features: [] };

  try {
    const source = map3D.getSource("route-line");
    if (!source) {
      map3D.addSource("route-line", {
        type: "geojson",
        data: geojson || emptyGeoJSON
      });
      map3D.addLayer({
        id: "route-line-casing",
        type: "line",
        source: "route-line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": 9, "line-opacity": 0.9 }
      });
      map3D.addLayer({
        id: "route-line-main",
        type: "line",
        source: "route-line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#2563eb", "line-width": 5, "line-opacity": 0.95 }
      });
    } else {
      source.setData(geojson || emptyGeoJSON);
    }
  } catch (err) {
    console.warn("3Dルート表示エラー:", err);
    return;
  }

  // ルート上の「徒歩○分 ・ 自転車○分」ラベルも同期する
  const routeLabel = geojson && typeof window.getActiveRouteLabel === "function"
    ? window.getActiveRouteLabel()
    : null;
  if (routeLabel) {
    if (!map3DRouteLabelMarker) {
      const element = document.createElement("div");
      element.style.cssText = "white-space:nowrap; padding:5px 12px; background:#ffffff; border:2px solid #2563eb; border-radius:9999px; box-shadow:0 3px 10px rgba(15,23,42,0.3); color:#1e3a8a; font-size:13px; font-weight:700; cursor:pointer;";
      element.addEventListener("click", () => {
        if (typeof window.toggleFootBikeRoute === "function") {
          window.toggleFootBikeRoute();
        }
      });
      map3DRouteLabelMarker = new maplibregl.Marker({ element, anchor: "center" })
        .setLngLat(routeLabel.lngLat)
        .addTo(map3D);
    } else {
      map3DRouteLabelMarker.setLngLat(routeLabel.lngLat);
    }
    map3DRouteLabelMarker.getElement().textContent = routeLabel.text;
  } else if (map3DRouteLabelMarker) {
    map3DRouteLabelMarker.remove();
    map3DRouteLabelMarker = null;
  }

  if (fitBounds && is3D && geojson?.geometry?.coordinates?.length) {
    const bounds = geojson.geometry.coordinates.reduce(
      (acc, coord) => acc.extend(coord),
      new maplibregl.LngLatBounds(
        geojson.geometry.coordinates[0],
        geojson.geometry.coordinates[0]
      )
    );
    map3D.fitBounds(bounds, { padding: { top: 50, bottom: 190, left: 50, right: 50 }, maxZoom: 17 });
  }
}

window.addEventListener("route-updated", (event) => {
  sync3DRoute(Boolean(event.detail?.fitBounds));
});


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
    popup.on("close", () => {
      if (openPopupMarkerKey === entry.key) openPopupMarkerKey = null;
    });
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

  try {
    if (is3D && map3D && map3D.loaded()) {
      sync3DUserLocation();
    }
  } catch (error) {
    console.warn("3D現在地の同期に失敗しました:", error);
  }

  return result;
};

  const originalUpdateAvatarSectorFor3D = updateUserAvatarMarkerForSector;
  updateUserAvatarMarkerForSector = function (...args) {
    const result = originalUpdateAvatarSectorFor3D(...args);
    try {
      sync3DUserMarkerVisual();
    } catch (error) {
      console.warn("3Dアバター表示の同期に失敗しました:", error);
    }
    return result;
  };

  const originalRefreshAvatarFor3D = refreshUserAvatarMarker;
  refreshUserAvatarMarker = function (...args) {
    const result = originalRefreshAvatarFor3D(...args);
    try {
      sync3DUserMarkerVisual();
    } catch (error) {
      console.warn("3Dアバター表示の同期に失敗しました:", error);
    }
    return result;
  };

  const originalApplyWalkingFor3D = applyAvatarWalkingClass;
  applyAvatarWalkingClass = function (...args) {
    const result = originalApplyWalkingFor3D(...args);
    try {
      if (map3DUserMarker) {
        const el = map3DUserMarker.getElement();
        if (el) el.classList.toggle("avatar-walking", userAvatarState.isWalking);
      }
    } catch (error) {
      console.warn("3Dアバター歩行表示の同期に失敗しました:", error);
    }
    return result;
  };

  // 元の loadPlaces を控えてから包む（これがないと検索・再読み込みが
  // ReferenceError で止まり、検索してもピンが大きくならない）
  const originalLoadPlacesFor3D = loadPlaces;

  loadPlaces = async function(...args) {

    const result = await originalLoadPlacesFor3D(...args);

    try {
      if (is3D && map3D) {
        sync3DPins();
      }
    } catch (error) {
      console.warn("3Dピンの同期に失敗しました:", error);
    }

    return result;

  };

  // 3D表示中は2D（Leaflet）側のポップアップを開いても、#map が
  // visibility:hidden で #map-3d に覆われるため画面に出ず、2Dへ戻した
  // 時点で初めて見えていた（Issue #594）。一覧・カード・検索など全ての
  // 入口は openSpotMarkerPopup を経由するため、ここで包み、3D中は
  // 対応する MapLibre マーカーのポップアップを開く。
  const originalOpenSpotMarkerPopupFor3D = openSpotMarkerPopup;
  openSpotMarkerPopup = function (marker, onShown = null) {
    if (!is3D || !map3D || !marker) {
      return originalOpenSpotMarkerPopupFor3D(marker, onShown);
    }
    const entry = spotMarkerEntries.find((e) => e.marker === marker)
      || spotMarkerEntries.find((e) => e.key === (marker._pinMeta && marker._pinMeta.key));
    const key = entry ? entry.key : (marker._pinMeta && marker._pinMeta.key);
    if (!entry || !key) {
      return originalOpenSpotMarkerPopupFor3D(marker, onShown);
    }
    if (!map3DMarkers.has(key)) {
      try { sync3DPins(); } catch (error) { console.warn("3Dピンの同期に失敗しました:", error); }
    }
    const marker3D = map3DMarkers.get(key);
    if (!marker3D) {
      return originalOpenSpotMarkerPopupFor3D(marker, onShown);
    }
    if (typeof onShown === "function") {
      try { onShown(marker); } catch (error) { console.warn("ポップアップ表示後の処理に失敗しました:", error); }
    }
    // 呼び出し側の map.setView は隠れた2D地図にしか効かないため、3D側も
    // スポット位置へ寄せる（ズームは現在の3D表示を維持する）。
    try {
      const latLng = typeof marker.getLatLng === "function" ? marker.getLatLng() : null;
      if (latLng) map3D.jumpTo({ center: [latLng.lng, latLng.lat] });
    } catch (error) {
      console.warn("3Dマップの移動に失敗しました:", error);
    }
    const popup3D = typeof marker3D.getPopup === "function" ? marker3D.getPopup() : null;
    if (!popup3D) return;
    // 開く直前に内容を作り直し、距離・挑戦可否を最新状態にする
    // （2D側で popupopen 時に内容を差し替える挙動と揃える）。
    try {
      if (typeof entry.createPopupContent === "function" && typeof popup3D.setDOMContent === "function") {
        popup3D.setDOMContent(entry.createPopupContent());
      }
    } catch (error) {
      console.warn("3Dポップアップ内容の更新に失敗しました:", error);
    }
    openPopupMarkerKey = key;
    try {
      const alreadyOpen = typeof popup3D.isOpen === "function" ? popup3D.isOpen() : false;
      if (!alreadyOpen) marker3D.togglePopup();
    } catch (error) {
      console.warn("3Dポップアップの表示に失敗しました:", error);
    }
  };

  async function toggleMap() {

    if (loading) return;

   if (!is3D) {

  // 3Dへ切替
  const center = map.getCenter();
  const zoom = map.getZoom();

  fitMap3DElement();
  map3DElement.style.display = "block";
  mapElement.style.visibility = "hidden";

  is3D = true;
  const resetBtn = document.getElementById("nav-reset-btn");
  if (resetBtn) resetBtn.style.display = is3D ? "" : "none";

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
    // 切替直後はレイアウト確定前の場合があるため、次フレームでも合わせ直す
    requestAnimationFrame(() => {
      if (is3D && map3D) map3D.resize();
    });
    sync3DPins();
    sync3DUserLocation();
    sync3DRoute(false);
    if (typeof window.__kankoreFootprintSync3D === "function") {
      window.__kankoreFootprintSync3D();
    }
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
  const resetBtn = document.getElementById("nav-reset-btn");
  if (resetBtn) resetBtn.style.display = is3D ? "" : "none";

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

  window.__kuroMap3D = {
    isActive: () => is3D,
    getMap: () => map3D,
    zoomIn: () => { if (map3D) map3D.zoomIn(); },
    zoomOut: () => { if (map3D) map3D.zoomOut(); },
    resetView: () => { if (map3D) map3D.easeTo({ bearing: -20, pitch: 55 }); }
  };
  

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
