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
  const grid = document.getElementById("stamp-grid");
  if (!grid) return;
  const retryHtml = showRetry
    ? `<button type="button" onclick="window.location.reload()" class="mt-3 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer">再読み込み</button>`
    : "";
  grid.innerHTML = `<div class="col-span-full py-10 px-4 text-center bg-white rounded-xl border border-red-200 text-red-600 text-sm font-medium">${message}${retryHtml ? `<div>${retryHtml}</div>` : ""}</div>`;
}

// スポット定義からフィルタータブ用カテゴリを構築
function buildStampCategories(stampsData) {
  const namedCategoryMap = new Map();
  let maxCategoryId = 0;

  stampsData.forEach((spot) => {
    const rawCat = typeof spot.stamp_category === "string" ? spot.stamp_category.trim() : "";
    const catId = spot.stamp_category_id !== null && spot.stamp_category_id !== undefined
      ? Number(spot.stamp_category_id)
      : NaN;

    if (rawCat && Number.isFinite(catId) && catId > 0) {
      if (!namedCategoryMap.has(catId)) {
        namedCategoryMap.set(catId, { id: catId, name: rawCat });
      }
      if (catId > maxCategoryId) {
        maxCategoryId = catId;
      }
    }
  });

  const numberedCategories = Array.from(namedCategoryMap.values()).sort((a, b) => a.id - b.id);

  const prefectureCategoryMap = new Map();
  let nextPrefCategoryId = maxCategoryId + 1;

  stampsData.forEach((spot) => {
    const rawCat = typeof spot.stamp_category === "string" ? spot.stamp_category.trim() : "";
    const catId = spot.stamp_category_id !== null && spot.stamp_category_id !== undefined
      ? Number(spot.stamp_category_id)
      : NaN;

    if (!rawCat || !Number.isFinite(catId) || catId <= 0) {
      const prefName = (typeof spot.prefecture === "string" ? spot.prefecture.trim() : "") || "その他";
      if (!prefectureCategoryMap.has(prefName)) {
        prefectureCategoryMap.set(prefName, { id: nextPrefCategoryId++, name: prefName });
      }
    }
  });

  return {
    categories: [...numberedCategories, ...Array.from(prefectureCategoryMap.values())],
    resolveCategoryId(spot) {
      const rawCat = typeof spot.stamp_category === "string" ? spot.stamp_category.trim() : "";
      const catId = spot.stamp_category_id !== null && spot.stamp_category_id !== undefined
        ? Number(spot.stamp_category_id)
        : NaN;
      if (rawCat && Number.isFinite(catId) && catId > 0) {
        return catId;
      }
      const prefName = (typeof spot.prefecture === "string" ? spot.prefecture.trim() : "") || "その他";
      return prefectureCategoryMap.get(prefName)?.id ?? 0;
    }
  };
}

// 1. データ取得（API のスポットマスターと DB 獲得状況を並列取得）
async function loadData() {
  let stampsData = null;
  let dbApiError = null;
  let dbBadgeData = null;

  try {
    const [stampsResult, dbBadgesResult] = await Promise.all([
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
        })
    ]);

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

  const { categories, resolveCategoryId } = buildStampCategories(stampsData);

  appData = {
    categories,
    stamps: stampsData.map((spot) => {
      const id = Number(spot.id);
      const idStr = String(id);
      const hit = saved[idStr];
      const paddedId = idStr.padStart(2, "0");
      const name = String(spot.name || "");
      const city = String(spot.city || "");
      const shortArea = String(spot.short_area || city || "");
      const baseEntry = {
        id,
        categoryId: resolveCategoryId(spot),
        name,
        canonicalName: name,
        description: String(spot.description || ""),
        shortArea,
        icon: String(spot.icon || "🏅"),
        lat: Number(spot.latitude),
        lng: Number(spot.longitude),
        tags: String(spot.tags || ""),
        prefecture: String(spot.prefecture || ""),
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
    ? `全国完全制覇まであと ${remaining} 箇所`
    : `🎉 全国完全制覇達成！`;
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