let appData = null;

// 地方（9区分）と47都道府県（JISコード順）の定義
const REGION_PREFECTURES = [
  { region: "北海道", prefectures: ["北海道"] },
  { region: "東北", prefectures: ["青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"] },
  { region: "関東", prefectures: ["茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県"] },
  { region: "中部", prefectures: ["新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県"] },
  { region: "近畿", prefectures: ["三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県"] },
  { region: "中国", prefectures: ["鳥取県", "島根県", "岡山県", "広島県", "山口県"] },
  { region: "四国", prefectures: ["徳島県", "香川県", "愛媛県", "高知県"] },
  { region: "九州", prefectures: ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県"] },
  { region: "沖縄", prefectures: ["沖縄県"] }
];

const PREFECTURE_META = (() => {
  const map = new Map();
  let jisCode = 1;
  REGION_PREFECTURES.forEach((group, regionIndex) => {
    group.prefectures.forEach((pref) => {
      map.set(pref, {
        region: group.region,
        regionIndex,
        jisCode: jisCode++
      });
    });
  });
  return map;
})();

const ALL_SPOTS_INITIAL_COUNT = 30;
const ALL_SPOTS_BATCH_SIZE = 30;

const viewState = {
  browseMode: "prefectures", // "prefectures" | "prefecture" | "all"
  selectedPrefecture: null,
  searchQuery: "",
  statusFilter: "all", // "all" | "collected" | "uncollected"
  allSpotsRenderedCount: 0
};

let allSpotsObserver = null;

function isFilterActive() {
  return viewState.searchQuery.trim() !== "" || viewState.statusFilter !== "all";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeSearchText(value) {
  return String(value || "").normalize("NFKC").toLowerCase();
}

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

// DBの user_badges と API のスポット定義を連動させる同期関数（DB取得成功時はDBを正として同期）
function mergeUserBadgesToLocalStorage(data, spotById) {
  if (data && data.status === "ok" && Array.isArray(data.badges)) {
    const synced = {};

    data.badges.forEach(row => {
      const idStr = String(row.spot_id);
      const spot = spotById[idStr];
      synced[idStr] = {
        isCollected: true,
        date: row.earned_date || "獲得済み",
        name: spot?.name || "",
        imagePath: spot?.badge_image_path || "",
        icon: spot?.icon || "🏅"
      };
    });

    localStorage.setItem("collectedStamps", JSON.stringify(synced));
  }
}

function renderBadgeLoadError(message, showRetry = true) {
  const container = document.getElementById("stamp-view");
  if (!container) return;
  const retryHtml = showRetry
    ? `<button type="button" onclick="window.location.reload()" class="mt-3 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer">再読み込み</button>`
    : "";
  container.innerHTML = `<div class="py-10 px-4 text-center bg-white rounded-xl border border-red-200 text-red-600 text-sm font-medium">${escapeHtml(message)}${retryHtml ? `<div>${retryHtml}</div>` : ""}</div>`;
}

// 1. データ取得（API のスポットマスターと DB 獲得状況を並列取得）
async function loadData() {
  let stampsData = null;
  let dbApiError = null;
  let dbBadgeData = null;

  try {
    const [stampsResult, dbBadgesResult, achievements] = await Promise.all([
      fetch("api/app_get_data.php?type=stamps", { credentials: "include", cache: "no-store" })
        .then(async res => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        }),
      fetch("api/get_user_badges.php", { credentials: "include", cache: "no-store" })
        .then(async res => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .catch(err => {
          dbApiError = err;
          console.warn("DBバッジ同期スキップ（localStorageを使用）:", err);
          return null;
        }),
      fetch("api/achievements.php", { credentials: "include", cache: "no-store" })
        .then(res => res.ok ? res.json() : null)
        .catch(() => null)
    ]);

    conqueredPrefectures.clear();
    if (Array.isArray(achievements?.conquests)) {
      for (const entry of achievements.conquests) {
        if (entry?.achieved === true && ["prefecture", "pref"].includes(entry.type)) {
          conqueredPrefectures.add(entry.name);
        }
      }
    }

    if (!stampsResult || stampsResult.status !== "success" || !Array.isArray(stampsResult.data)) {
      throw new Error("Invalid stamps master API response");
    }

    stampsData = stampsResult.data;
    dbBadgeData = dbBadgesResult;
  } catch (err) {
    console.error("スタンプ帳データ取得エラー:", err);
    renderBadgeLoadError("スタンプデータの読み込みに失敗しました。");
    return;
  }

  const spotById = {};
  stampsData.forEach((spot) => {
    spotById[String(spot.id)] = spot;
  });

  if (dbBadgeData) {
    mergeUserBadgesToLocalStorage(dbBadgeData, spotById);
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

  appData = {
    stamps: stampsData.map((spot) => {
      const id = Number(spot.id);
      const idStr = String(id);
      const hit = saved[idStr];
      const paddedId = idStr.padStart(2, "0");
      const name = String(spot.name || "");
      const prefecture = String(spot.prefecture || "").trim();
      const city = String(spot.city || "").trim();
      const stampCategory = typeof spot.stamp_category === "string" ? spot.stamp_category.trim() : "";
      const rawCatId = spot.stamp_category_id !== null && spot.stamp_category_id !== undefined
        ? Number(spot.stamp_category_id)
        : NaN;
      const stampCategoryId = Number.isFinite(rawCatId) && rawCatId > 0 ? rawCatId : null;
      const shortArea = String(spot.short_area || city || "").trim();
      const subAreaKey = stampCategory || shortArea || city || "その他";

      const baseEntry = {
        id,
        name,
        canonicalName: name,
        description: String(spot.description || ""),
        shortArea,
        stampCategory,
        stampCategoryId,
        subAreaKey,
        icon: String(spot.icon || "🏅"),
        lat: Number(spot.latitude),
        lng: Number(spot.longitude),
        tags: String(spot.tags || ""),
        prefecture,
        city
      };

      if (hit && hit.isCollected) {
        const badgeImgPath =
          (typeof spot.badge_image_path === "string" && spot.badge_image_path.trim()) ||
          hit.imagePath ||
          `assets/badges/spot_${paddedId}.png`;

        return {
          ...baseEntry,
          isCollected: true,
          date: hit.date || "獲得済み",
          badgeImg: badgeImgPath
        };
      }
      return baseEntry;
    })
  };

  renderApp();
  const errorSlot = document.getElementById("badge-sync-error-slot");
  if (errorSlot) {
    if (dbApiError) {
      errorSlot.classList.remove("hidden");
      errorSlot.innerHTML = `<div id="badge-sync-error" class="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-2"><span>サーバーから獲得情報を取得できませんでした。</span><button type="button" onclick="window.location.reload()" class="px-2.5 py-1 rounded-md bg-amber-600 text-white font-semibold shrink-0 cursor-pointer">再読み込み</button></div>`;
    } else {
      errorSlot.classList.add("hidden");
      errorSlot.innerHTML = "";
    }
  }
}

// 2. グルーピング・フィルタの純粋関数群
function buildPrefectureStats(prefectureName, stamps) {
  const total = stamps.length;
  const collected = stamps.filter(s => s.isCollected).length;
  const remaining = total - collected;
  const percent = total > 0 ? Math.round((collected / total) * 100) : 0;
  return {
    prefecture: prefectureName,
    stamps,
    total,
    collected,
    remaining,
    percent,
    isCompleted: total > 0 && remaining === 0
  };
}

function groupStampsByRegionAndPrefecture(stamps) {
  const byPref = new Map();
  stamps.forEach((stamp) => {
    const pref = stamp.prefecture && PREFECTURE_META.has(stamp.prefecture)
      ? stamp.prefecture
      : "その他";
    if (!byPref.has(pref)) {
      byPref.set(pref, []);
    }
    byPref.get(pref).push(stamp);
  });

  const regions = [];
  REGION_PREFECTURES.forEach((regionDef) => {
    const activePrefs = [];
    regionDef.prefectures.forEach((prefName) => {
      const list = byPref.get(prefName);
      if (list && list.length > 0) {
        activePrefs.push(buildPrefectureStats(prefName, list));
      }
    });
    if (activePrefs.length > 0) {
      const total = activePrefs.reduce((sum, p) => sum + p.total, 0);
      const collected = activePrefs.reduce((sum, p) => sum + p.collected, 0);
      regions.push({
        region: regionDef.region,
        prefectures: activePrefs,
        total,
        collected
      });
    }
  });

  if (byPref.has("その他")) {
    const list = byPref.get("その他");
    const stats = buildPrefectureStats("その他", list);
    regions.push({
      region: "その他",
      prefectures: [stats],
      total: stats.total,
      collected: stats.collected
    });
  }

  return regions;
}

function groupPrefectureStampsBySubArea(stamps) {
  const map = new Map();
  stamps.forEach((stamp) => {
    const key = stamp.subAreaKey || stamp.stampCategory || stamp.shortArea || stamp.city || "その他";
    if (!map.has(key)) {
      map.set(key, {
        name: key,
        stampCategoryId: stamp.stampCategoryId ?? null,
        minSpotId: stamp.id,
        stamps: []
      });
    }
    const group = map.get(key);
    group.stamps.push(stamp);
    if (stamp.id < group.minSpotId) {
      group.minSpotId = stamp.id;
    }
    if (stamp.stampCategoryId !== null && (group.stampCategoryId === null || stamp.stampCategoryId < group.stampCategoryId)) {
      group.stampCategoryId = stamp.stampCategoryId;
    }
  });

  const groups = Array.from(map.values()).map((group) => {
    const total = group.stamps.length;
    const collected = group.stamps.filter(s => s.isCollected).length;
    return {
      ...group,
      total,
      collected
    };
  });

  groups.sort((a, b) => {
    const aHasCat = a.stampCategoryId !== null;
    const bHasCat = b.stampCategoryId !== null;
    if (aHasCat && bHasCat) return a.stampCategoryId - b.stampCategoryId;
    if (aHasCat) return -1;
    if (bHasCat) return 1;
    if (b.total !== a.total) return b.total - a.total;
    return a.minSpotId - b.minSpotId;
  });

  return groups;
}

function filterStamps(stamps, searchQuery, statusFilter) {
  const normalizedQuery = normalizeSearchText(searchQuery).trim();
  const tokens = normalizedQuery ? normalizedQuery.split(/[\s\u3000]+/).filter(Boolean) : [];

  return stamps.filter((stamp) => {
    if (statusFilter === "collected" && !stamp.isCollected) return false;
    if (statusFilter === "uncollected" && stamp.isCollected) return false;

    if (tokens.length === 0) return true;

    const localizedName = localizeBadgeText(stamp.name, stamp.canonicalName);
    const haystack = normalizeSearchText([
      stamp.name,
      localizedName,
      stamp.prefecture,
      stamp.city,
      stamp.shortArea,
      stamp.stampCategory,
      stamp.tags
    ].join(" "));

    return tokens.every(token => haystack.includes(token));
  });
}

function groupStampsByPrefectureFlat(stamps) {
  const map = new Map();
  stamps.forEach((stamp) => {
    const pref = stamp.prefecture && PREFECTURE_META.has(stamp.prefecture)
      ? stamp.prefecture
      : "その他";
    if (!map.has(pref)) {
      map.set(pref, []);
    }
    map.get(pref).push(stamp);
  });

  const groups = Array.from(map.entries()).map(([prefecture, list]) => ({
    prefecture,
    jisCode: PREFECTURE_META.get(prefecture)?.jisCode ?? 999,
    stamps: list,
    total: list.length,
    collected: list.filter(s => s.isCollected).length
  }));

  groups.sort((a, b) => a.jisCode - b.jisCode);
  return groups;
}

// 3. 画面全体の描画更新
function renderApp() {
  if (!appData) return;
  renderSummary();
  renderFilterControls();
  renderCurrentView();
}

// 4. サマリー（一番上のカード）の更新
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
    ? `全国完全制覇まであと ${remaining} 箇所`
    : `🎉 全国完全制覇達成！`;
}

// 5. 検索・獲得状態フィルタバーの状態同期
function renderFilterControls() {
  const searchInput = document.getElementById("stamp-search-input");
  const clearSearchBtn = document.getElementById("stamp-search-clear");
  const statusButtons = document.querySelectorAll("#status-filter-group [data-status-filter]");
  const banner = document.getElementById("active-filter-banner");
  const bannerSummary = document.getElementById("active-filter-summary");

  if (searchInput && searchInput.value !== viewState.searchQuery) {
    searchInput.value = viewState.searchQuery;
  }

  if (clearSearchBtn) {
    if (viewState.searchQuery.length > 0) {
      clearSearchBtn.classList.remove("hidden");
      clearSearchBtn.classList.add("flex");
    } else {
      clearSearchBtn.classList.add("hidden");
      clearSearchBtn.classList.remove("flex");
    }
  }

  const activeBtnClass = "py-1.5 px-2 rounded-lg text-xs font-bold bg-white text-emerald-700 shadow-xs transition cursor-pointer";
  const inactiveBtnClass = "py-1.5 px-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 transition cursor-pointer";
  statusButtons.forEach((btn) => {
    const isActive = btn.dataset.statusFilter === viewState.statusFilter;
    btn.className = isActive ? activeBtnClass : inactiveBtnClass;
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
  });

  if (banner && bannerSummary) {
    if (isFilterActive()) {
      const matchedCount = filterStamps(appData.stamps, viewState.searchQuery, viewState.statusFilter).length;
      const parts = [];
      if (viewState.searchQuery.trim() !== "") {
        parts.push(`「${viewState.searchQuery.trim()}」`);
      }
      if (viewState.statusFilter === "collected") {
        parts.push("獲得済み");
      } else if (viewState.statusFilter === "uncollected") {
        parts.push("未獲得");
      }
      bannerSummary.textContent = `絞り込み中：${parts.join(" ・ ")}（${matchedCount}件）`;
      banner.classList.remove("hidden");
      banner.classList.add("flex");
    } else {
      bannerSummary.textContent = "";
      banner.classList.add("hidden");
      banner.classList.remove("flex");
    }
  }
}

// 6. スポットカードの共通描画
function renderStampCard(stamp) {
  const displayName = localizeBadgeText(stamp.name, stamp.canonicalName);
  const safeName = escapeHtml(displayName);
  const safeShortArea = escapeHtml(stamp.shortArea);

  if (stamp.isCollected && stamp.badgeImg) {
    return `
      <div onclick="openBadgeModal(${stamp.id})" role="button" tabindex="0" class="cursor-pointer bg-white rounded-xl p-2.5 flex flex-col items-center justify-between text-center shadow-sm border border-emerald-100/90 relative overflow-hidden group hover:shadow-md transition active:scale-95 animate-fade-in">
        <span class="absolute top-1.5 right-1.5 text-[10px] font-semibold px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/50">${safeShortArea}</span>
        <div class="w-12 h-12 rounded-full bg-emerald-50/60 border-2 border-emerald-500/80 flex items-center justify-center shadow-inner relative mt-1 overflow-hidden p-1 animate-pulse">
          <img src="${escapeHtml(stamp.badgeImg)}" alt="${safeName} バッジ" loading="lazy" decoding="async"
               onload="this.parentElement.classList.remove('animate-pulse'); this.style.opacity='1';"
               onerror="this.style.display='none'; this.parentElement.classList.remove('animate-pulse'); this.nextElementSibling.style.display='inline';"
               style="opacity:0; transition: opacity .3s;"
               class="w-full h-full object-contain select-none group-hover:scale-110 transition-transform" />
          <span style="display:none;" class="text-xl">${escapeHtml(stamp.icon || "🏅")}</span>
          <div class="absolute inset-0 rounded-full stamp-shine pointer-events-none"></div>
        </div>
        <div class="mt-1.5 w-full">
          <span class="text-xs font-bold text-slate-800 block truncate">${safeName}</span>
          <span class="text-[10px] text-emerald-600 font-medium scale-90 block mt-0.5">${escapeHtml(stamp.date)}</span>
        </div>
      </div>`;
  }

  return `
    <div onclick="openBadgeModal(${stamp.id})" role="button" tabindex="0" class="cursor-pointer bg-slate-100/70 border-2 border-dashed border-slate-300 rounded-xl p-2.5 flex flex-col items-center justify-between text-center min-h-[110px] relative hover:border-slate-400 transition animate-fade-in">
      <span class="absolute top-1.5 right-1.5 text-[10px] font-medium px-1 py-0.5 rounded bg-slate-200/60 text-slate-500">${safeShortArea}</span>
      <div class="w-11 h-11 rounded-full bg-slate-200/70 flex items-center justify-center text-slate-400 mt-1">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <rect height="10" rx="2" width="14" x="5" y="11"></rect><circle cx="12" cy="16" r="1.5"></circle><path d="M8 11V7a4 4 0 018 0v4"></path>
        </svg>
      </div>
      <div class="mt-1 w-full">
        <span class="text-xs font-medium text-slate-600 block truncate">${safeName}</span>
        <span class="text-[10px] text-slate-400 block mt-0.5">未獲得・接近で解放</span>
      </div>
    </div>`;
}

function disconnectAllSpotsObserver() {
  if (allSpotsObserver) {
    allSpotsObserver.disconnect();
    allSpotsObserver = null;
  }
}

// 7. ビュー別レンダリング制御
function renderCurrentView() {
  disconnectAllSpotsObserver();
  const container = document.getElementById("stamp-view");
  if (!container) return;

  if (isFilterActive()) {
    renderFilteredResultView(container);
    return;
  }

  if (viewState.browseMode === "prefecture" && viewState.selectedPrefecture) {
    renderPrefectureDetailView(container, viewState.selectedPrefecture);
    return;
  }

  if (viewState.browseMode === "all") {
    renderAllSpotsView(container);
    return;
  }

  renderPrefectureListView(container);
}

const conqueredPrefectures = new Set();

function prefectureMark(name, completed = false) {
  return completed || conqueredPrefectures.has(name)
    ? `<span class="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">制覇</span>`
    : "";
}

// 第1層：地方・都道府県一覧ビュー
function renderPrefectureListView(container) {
  const regions = groupStampsByRegionAndPrefecture(appData.stamps);

  let html = `
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-bold text-slate-800">都道府県から探す</h3>
      <button type="button" data-action="open-all" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50 shadow-xs transition active:scale-95 cursor-pointer">
        <span>すべてのスポットを見る</span>
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round"></path>
        </svg>
      </button>
    </div>`;

  regions.forEach((regionGroup) => {
    html += `
      <section class="space-y-2.5">
        <div class="flex items-center justify-between px-0.5">
          <div class="flex items-center gap-2">
            <span class="w-1 h-4 rounded-full bg-emerald-600 inline-block"></span>
            <h4 class="text-sm font-bold text-slate-800">${escapeHtml(regionGroup.region)}</h4>
          </div>
          <span class="text-xs font-semibold text-slate-500">${regionGroup.collected} / ${regionGroup.total}</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">`;

    regionGroup.prefectures.forEach((pref) => {
      const cardClass = pref.isCompleted
        ? "bg-gradient-to-br from-amber-50/80 to-emerald-50/50 border-amber-300 hover:border-amber-400"
        : "bg-white border-slate-200/90 hover:border-emerald-300";
      const barColorClass = pref.isCompleted ? "bg-amber-400" : "bg-emerald-500";
      const statusHtml = pref.isCompleted || conqueredPrefectures.has(pref.prefecture)
        ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">★ 制覇済み</span>`
        : `<span class="text-[11px] text-slate-500 font-medium">${escapeHtml(pref.prefecture)}制覇まであと${pref.remaining}件</span>`;

      html += `
        <button type="button" data-action="open-prefecture" data-prefecture="${escapeHtml(pref.prefecture)}" class="w-full text-left rounded-2xl p-3.5 border shadow-xs hover:shadow-md transition active:scale-[0.99] cursor-pointer animate-fade-in ${cardClass}">
          <div class="flex items-center justify-between gap-2 mb-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-base font-bold text-slate-900">${escapeHtml(pref.prefecture)}</span>
              ${prefectureMark(pref.prefecture, pref.isCompleted)}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-sm font-extrabold text-slate-800">${pref.collected} <span class="text-xs font-medium text-slate-400">/ ${pref.total}</span></span>
              <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round"></path>
              </svg>
            </div>
          </div>
          <div class="w-full bg-slate-200/70 rounded-full h-2 overflow-hidden mb-2">
            <div class="${barColorClass} h-full rounded-full transition-all duration-500" style="width: ${pref.percent}%"></div>
          </div>
          <div class="flex items-center justify-between gap-2">
            ${statusHtml}
            <span class="text-[11px] font-bold ${pref.isCompleted ? "text-amber-700" : "text-emerald-700"}">${pref.percent}%</span>
          </div>
        </button>`;
    });

    html += `
        </div>
      </section>`;
  });

  container.innerHTML = html;
}

// 第2層：都道府県内のスポット一覧ビュー（小エリア見出し付き）
function renderPrefectureDetailView(container, prefName) {
  const prefStamps = appData.stamps.filter((s) => {
    const resolved = s.prefecture && PREFECTURE_META.has(s.prefecture) ? s.prefecture : "その他";
    return resolved === prefName;
  });

  if (prefStamps.length === 0) {
    viewState.browseMode = "prefectures";
    viewState.selectedPrefecture = null;
    renderPrefectureListView(container);
    return;
  }

  const stats = buildPrefectureStats(prefName, prefStamps);
  const subAreas = groupPrefectureStampsBySubArea(prefStamps);
  const barColorClass = stats.isCompleted ? "bg-amber-400" : "bg-emerald-500";
  const statusBadge = stats.isCompleted || conqueredPrefectures.has(prefName)
    ? `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">★ 制覇済み</span>`
    : `<span class="text-xs font-medium text-slate-500">${escapeHtml(prefName)}制覇まであと${stats.remaining}件</span>`;

  let html = `
    <div class="space-y-3">
      <button type="button" data-action="back-prefectures" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 shadow-xs transition active:scale-95 cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 19l-7-7 7-7" stroke-linecap="round" stroke-linejoin="round"></path>
        </svg>
        <span>都道府県一覧に戻る</span>
      </button>

      <section class="bg-white rounded-2xl p-4 border ${stats.isCompleted ? "border-amber-300" : "border-slate-200/90"} shadow-xs space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-lg font-bold text-slate-900">${escapeHtml(prefName)} ${prefectureMark(prefName)}</h3>
          <div class="text-right">
            <span class="text-base font-extrabold text-slate-900">${stats.collected}</span>
            <span class="text-xs text-slate-500 font-medium">/ ${stats.total} 箇所</span>
          </div>
        </div>
        <div class="w-full bg-slate-200/70 rounded-full h-2 overflow-hidden">
          <div class="${barColorClass} h-full rounded-full transition-all duration-500" style="width: ${stats.percent}%"></div>
        </div>
        <div class="flex items-center justify-between gap-2">
          ${statusBadge}
          <span class="text-xs font-bold ${stats.isCompleted ? "text-amber-700" : "text-emerald-700"}">${stats.percent}%</span>
        </div>
      </section>
    </div>`;

  subAreas.forEach((group) => {
    html += `
      <section class="space-y-2">
        <div class="flex items-center justify-between px-0.5 pt-1">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-1 h-4 rounded-full bg-emerald-500 inline-block shrink-0"></span>
            <h4 class="text-sm font-bold text-slate-800 truncate">${escapeHtml(localizeBadgeText(group.name))}</h4>
          </div>
          <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 shrink-0">${group.collected} / ${group.total}</span>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 stamp-card-grid">
          ${group.stamps.map(renderStampCard).join("")}
        </div>
      </section>`;
  });

  container.innerHTML = html;
}

function setupAllSpotsObserver() {
  disconnectAllSpotsObserver();
  if (typeof IntersectionObserver !== "function") return;
  const sentinel = document.getElementById("all-spots-sentinel");
  if (!sentinel) return;

  const scrollRoot = document.querySelector(".badge-scroll") || null;
  allSpotsObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        appendMoreAllSpots();
      }
    },
    {
      root: scrollRoot,
      rootMargin: "200px 0px"
    }
  );
  allSpotsObserver.observe(sentinel);
}

function appendMoreAllSpots() {
  if (!appData || !Array.isArray(appData.stamps)) return;
  if (viewState.browseMode !== "all" || isFilterActive()) return;

  const grid = document.getElementById("all-spots-grid");
  if (!grid) {
    disconnectAllSpotsObserver();
    return;
  }

  const total = appData.stamps.length;
  const start = viewState.allSpotsRenderedCount;
  const end = Math.min(start + ALL_SPOTS_BATCH_SIZE, total);

  if (start < end) {
    const chunkHtml = appData.stamps.slice(start, end).map(renderStampCard).join("");
    grid.insertAdjacentHTML("beforeend", chunkHtml);
    viewState.allSpotsRenderedCount = end;
  }

  const loadMoreWrap = document.getElementById("all-spots-load-more-wrap");
  if (viewState.allSpotsRenderedCount >= total) {
    disconnectAllSpotsObserver();
    if (loadMoreWrap) {
      loadMoreWrap.remove();
    }
    return;
  }

  const remaining = total - viewState.allSpotsRenderedCount;
  const progressText = document.getElementById("all-spots-progress-text");
  if (progressText) {
    progressText.textContent = `${viewState.allSpotsRenderedCount} / ${total} 件を表示中`;
  }
  const loadMoreBtnSpan = loadMoreWrap ? loadMoreWrap.querySelector('[data-action="load-more-all"] span') : null;
  if (loadMoreBtnSpan) {
    loadMoreBtnSpan.textContent = `もっと見る（残り${remaining}件）`;
  }
}

// 副導線：全件表示ビュー（カテゴリタブなし・段階描画）
function renderAllSpotsView(container) {
  const total = appData.stamps.length;
  const collected = appData.stamps.filter(s => s.isCollected).length;
  const initialCount = viewState.allSpotsRenderedCount > 0
    ? Math.min(viewState.allSpotsRenderedCount, total)
    : Math.min(ALL_SPOTS_INITIAL_COUNT, total);
  viewState.allSpotsRenderedCount = initialCount;
  const remaining = total - initialCount;

  const loadMoreHtml = remaining > 0
    ? `
      <div id="all-spots-load-more-wrap" class="pt-2 pb-1 flex flex-col items-center gap-2">
        <p id="all-spots-progress-text" class="text-xs font-medium text-slate-500">${initialCount} / ${total} 件を表示中</p>
        <button type="button" data-action="load-more-all" class="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50 shadow-xs transition active:scale-95 cursor-pointer">
          <span>もっと見る（残り${remaining}件）</span>
        </button>
        <div id="all-spots-sentinel" class="h-1 w-full" aria-hidden="true"></div>
      </div>`
    : "";

  let html = `
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <button type="button" data-action="back-prefectures" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 shadow-xs transition active:scale-95 cursor-pointer">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 19l-7-7 7-7" stroke-linecap="round" stroke-linejoin="round"></path>
          </svg>
          <span>都道府県一覧に戻る</span>
        </button>
        <span class="text-xs font-bold text-slate-600">すべてのスポット（${collected} / ${total}）</span>
      </div>
      <div id="all-spots-grid" class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 stamp-card-grid">
        ${appData.stamps.slice(0, initialCount).map(renderStampCard).join("")}
      </div>
      ${loadMoreHtml}
    </div>`;

  container.innerHTML = html;
  if (remaining > 0) {
    setupAllSpotsObserver();
  }
}

// U5：検索・獲得状態フィルタ適用中の結果ビュー（都道府県見出しでグルーピング）
function renderFilteredResultView(container) {
  const matched = filterStamps(appData.stamps, viewState.searchQuery, viewState.statusFilter);

  if (matched.length === 0) {
    container.innerHTML = `
      <div class="stamp-empty-state bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-xs animate-fade-in">
        <div class="w-12 h-12 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7"></circle>
            <path d="M21 21l-4.35-4.35" stroke-linecap="round" stroke-linejoin="round"></path>
          </svg>
        </div>
        <div class="space-y-1">
          <p class="text-sm font-bold text-slate-800">該当するスポットがありません</p>
          <p class="text-xs text-slate-500">検索キーワードや獲得状態の条件を変更してお試しください。</p>
        </div>
        <button type="button" data-action="clear-filters" class="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer">条件を解除</button>
      </div>`;
    // #556: 空状態カードが下部ナビに隠れて「条件を解除」ボタンが見えないことがあるため、
    // 表示直後にカード自体が見える位置までスクロールする
    const emptyState = container.querySelector(".stamp-empty-state");
    if (emptyState && typeof emptyState.scrollIntoView === "function") {
      emptyState.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return;
  }

  const prefGroups = groupStampsByPrefectureFlat(matched);
  let html = "";
  prefGroups.forEach((group) => {
    html += `
      <section class="space-y-2">
        <div class="flex items-center justify-between px-0.5">
          <div class="flex items-center gap-2">
            <span class="w-1 h-4 rounded-full bg-emerald-600 inline-block"></span>
            <h3 class="text-sm font-bold text-slate-800">${escapeHtml(group.prefecture)} ${prefectureMark(group.prefecture)}</h3>
          </div>
          <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70">${group.total}件</span>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 stamp-card-grid">
          ${group.stamps.map(renderStampCard).join("")}
        </div>
      </section>`;
  });

  container.innerHTML = html;
}

// 8. 画面遷移・フィルタ操作
function scrollStampViewToTop() {
  const scrollContainer = document.querySelector(".badge-scroll");
  if (scrollContainer && typeof scrollContainer.scrollTo === "function") {
    scrollContainer.scrollTo({ top: 0, behavior: "smooth" });
  } else if (scrollContainer) {
    scrollContainer.scrollTop = 0;
  }
}

function openPrefectureView(prefName) {
  viewState.browseMode = "prefecture";
  viewState.selectedPrefecture = prefName;
  viewState.allSpotsRenderedCount = 0;
  renderCurrentView();
  scrollStampViewToTop();
}

function backToPrefectureList() {
  viewState.browseMode = "prefectures";
  viewState.selectedPrefecture = null;
  viewState.allSpotsRenderedCount = 0;
  renderCurrentView();
  scrollStampViewToTop();
}

function openAllSpotsView() {
  viewState.browseMode = "all";
  viewState.selectedPrefecture = null;
  viewState.allSpotsRenderedCount = 0;
  renderCurrentView();
  scrollStampViewToTop();
}

function clearFilters() {
  viewState.searchQuery = "";
  viewState.statusFilter = "all";
  const searchInput = document.getElementById("stamp-search-input");
  if (searchInput) {
    searchInput.value = "";
  }
  if (!appData) return;
  renderFilterControls();
  renderCurrentView();
}

// 9. バッジ詳細モーダル制御
let quizHistoryRequestSeq = 0;

function hideModalQuizHistory() {
  const section = document.getElementById("modal-quiz-history");
  const body = document.getElementById("modal-quiz-history-body");
  if (section) {
    section.style.display = "none";
  }
  if (body) {
    body.innerHTML = "";
  }
}

function renderModalQuizHistoryItems(items) {
  return items.map((item, index) => {
    const isCorrect = Boolean(item.is_correct);
    const correctChoice = Number(item.correct_choice);
    const selectedChoice = Number(item.selected_choice);
    const choices = Array.isArray(item.choices) ? item.choices : [];
    const explanation = typeof item.explanation === "string" ? item.explanation.trim() : "";

    const choicesHtml = choices.map((choiceText, choiceIdx) => {
      const choiceNum = choiceIdx + 1;
      const isCorrectChoice = choiceNum === correctChoice;
      const isSelectedChoice = choiceNum === selectedChoice;

      let choiceClass = "modal-quiz-choice";
      if (isCorrectChoice) {
        choiceClass += " is-correct";
      } else if (isSelectedChoice) {
        choiceClass += " is-wrong";
      }

      const tags = [];
      if (isCorrectChoice) {
        tags.push('<span class="modal-quiz-choice-tag is-correct">正解</span>');
      }
      if (isSelectedChoice) {
        const selectedTagClass = isCorrectChoice ? "is-selected-correct" : "is-selected-wrong";
        tags.push(`<span class="modal-quiz-choice-tag ${selectedTagClass}">自分の回答</span>`);
      }

      const tagsHtml = tags.length > 0
        ? `<span class="modal-quiz-choice-tags">${tags.join("")}</span>`
        : "";

      return `
        <li class="${choiceClass}">
          <span class="modal-quiz-choice-text">${choiceNum}. ${escapeHtml(choiceText)}</span>
          ${tagsHtml}
        </li>`;
    }).join("");

    const resultBadgeClass = isCorrect ? "is-correct" : "is-wrong";
    const resultLabel = isCorrect ? "正解" : "不正解";
    const explanationHtml = explanation
      ? `<p class="modal-quiz-explanation">${escapeHtml(explanation)}</p>`
      : "";

    return `
      <div class="modal-quiz-history-item">
        <div class="modal-quiz-history-head">
          <span class="modal-quiz-history-num">Q${index + 1}</span>
          <span class="modal-quiz-result-badge ${resultBadgeClass}">${resultLabel}</span>
        </div>
        <p class="modal-quiz-question">${escapeHtml(item.question_text)}</p>
        <ul class="modal-quiz-choices">${choicesHtml}</ul>
        ${explanationHtml}
      </div>`;
  }).join("");
}

async function loadModalQuizHistory(spotId, reqSeq) {
  const section = document.getElementById("modal-quiz-history");
  const body = document.getElementById("modal-quiz-history-body");
  if (!section || !body) return;

  section.style.display = "block";
  body.innerHTML = '<p class="modal-quiz-history-loading">読み込み中...</p>';

  try {
    const res = await fetch(`api/quiz_history.php?spot_id=${encodeURIComponent(String(spotId))}`, {
      credentials: "include",
      cache: "no-store"
    });
    if (reqSeq !== quizHistoryRequestSeq) return;
    if (!res.ok) {
      hideModalQuizHistory();
      return;
    }

    const data = await res.json();
    if (reqSeq !== quizHistoryRequestSeq) return;

    if (!data || data.status !== "success" || !Array.isArray(data.items)) {
      hideModalQuizHistory();
      return;
    }

    if (data.items.length === 0) {
      section.style.display = "block";
      body.innerHTML = '<p class="modal-quiz-history-empty">まだクイズに挑戦していません</p>';
      return;
    }

    section.style.display = "block";
    body.innerHTML = renderModalQuizHistoryItems(data.items);
  } catch (err) {
    if (reqSeq !== quizHistoryRequestSeq) return;
    console.warn("クイズ履歴の取得をスキップしました:", err);
    hideModalQuizHistory();
  }
}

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
    // 読み込み中はスケルトン（脈動）で「読み込んでいる」ことを示す（Issue #203）
    visualEl.classList.add("animate-pulse");
    img.style.opacity = "0";
    img.style.transition = "opacity .3s";
    img.onload = () => {
      visualEl.classList.remove("animate-pulse");
      img.style.opacity = "1";
    };
    img.src = stamp.badgeImg;
    img.alt = `${stamp.name} バッジ`;
    img.decoding = "async";
    img.className = "w-full h-full object-contain";
    img.onerror = () => {
      visualEl.classList.remove("animate-pulse");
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

  const reqSeq = ++quizHistoryRequestSeq;
  loadModalQuizHistory(stamp.id, reqSeq);

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function closeBadgeModal() {
  quizHistoryRequestSeq++;
  const modal = document.getElementById("badge-detail-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  hideModalQuizHistory();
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

(function initStampViewEvents() {
  const searchInput = document.getElementById("stamp-search-input");
  const clearSearchBtn = document.getElementById("stamp-search-clear");
  const statusGroup = document.getElementById("status-filter-group");
  const clearFiltersBtn = document.getElementById("clear-filters-btn");
  const viewContainer = document.getElementById("stamp-view");

  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      viewState.searchQuery = e.target.value || "";
      if (!appData) return;
      renderFilterControls();
      renderCurrentView();
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener("click", () => {
      viewState.searchQuery = "";
      if (searchInput) {
        searchInput.value = "";
        searchInput.focus();
      }
      if (!appData) return;
      renderFilterControls();
      renderCurrentView();
    });
  }

  if (statusGroup) {
    statusGroup.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-status-filter]");
      if (!btn) return;
      const nextFilter = btn.dataset.statusFilter;
      if (!nextFilter || nextFilter === viewState.statusFilter) return;
      viewState.statusFilter = nextFilter;
      if (!appData) return;
      renderFilterControls();
      renderCurrentView();
    });
  }

  if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener("click", clearFilters);
  }

  if (viewContainer) {
    viewContainer.addEventListener("click", (e) => {
      const actionEl = e.target.closest("[data-action]");
      if (!actionEl) return;
      const action = actionEl.dataset.action;
      if (action === "open-prefecture") {
        const pref = actionEl.dataset.prefecture;
        if (pref) openPrefectureView(pref);
      } else if (action === "back-prefectures") {
        backToPrefectureList();
      } else if (action === "open-all") {
        openAllSpotsView();
      } else if (action === "load-more-all") {
        appendMoreAllSpots();
      } else if (action === "clear-filters") {
        clearFilters();
      }
    });

    viewContainer.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest('[role="button"][onclick]');
      if (card) {
        e.preventDefault();
        card.click();
      }
    });
  }
})();

document.addEventListener("change", (event) => {
  if (event.target && event.target.matches("[data-language]") && appData) {
    setTimeout(() => renderApp(), 0);
  }
});

document.head.insertAdjacentHTML("beforeend", "<style>.animate-fade-in { animation: fadeIn 0.3s ease-out; } @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }</style>");
// 初期読み込み表示（#pageLoading）は、初期データ取得の成否にかかわらず
// 最後に必ず隠す。万一取得が終わらない場合に備え20秒の保険も置く（Issue #405）。
const hideBadgePageLoading = () => {
  const el = document.getElementById("pageLoading");
  if (el) el.style.display = "none";
};
setTimeout(hideBadgePageLoading, 20000);
loadData().finally(hideBadgePageLoading);
