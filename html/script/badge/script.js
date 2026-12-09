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

// ★【追加】SQLのVALUESやSELECT句のカンマ区切り値を安全に分割するヘルパー（クイズ画面と共通仕様）
function splitSqlValues(str) {
  return (str.match(/(['"])(?:\\.|''|""|(?!\1)[\s\S])*\1|[^,\s][^,]*/g) || []).map(v => {
    v = v.trim();
    if ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"'))) {
      const quote = v[0];
      return v.slice(1, -1).replace(new RegExp(quote + quote, "g"), quote);
    }
    return v === "NULL" ? null : v;
  });
}

// ★【追加】badge.sql から全スポットのバッジ情報（画像パス・バッジ名）を抽出してマップ化
function parseAllBadgesSql(sql) {
  const cleanSql = sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const badgeMap = {};

  const registerRow = (cols) => {
    const id = Number(cols[0]);
    if (!id || id < 1 || id > 39) return;

    const col3 = cols[3] || "";
    const isImagePath = /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(col3) || col3.includes("/");

    if (isImagePath) {
      badgeMap[String(id)] = {
        id,
        name: cols[1] || "",
        fileName: cols[2] || "",
        imagePath: col3, // 例: "badgepng/01_神戸ポートタワー.png"
        icon: "🏅"
      };
    } else {
      badgeMap[String(id)] = {
        id,
        name: cols[1] || "",
        fileName: "",
        imagePath: "",
        description: cols[2] || "",
        icon: col3 || "🏅"
      };
    }
  };

  // パターン1: INSERT INTO badges ... VALUES (...), (...)
  const valuesRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w*[`"]?[\s\S]*?VALUES\s*([\s\S]*?)(?:ON\s+DUPLICATE|;)/gi;
  let vMatch;
  while ((vMatch = valuesRegex.exec(cleanSql)) !== null) {
    const rowMatches = vMatch[1].match(/\((?:[^()'"]|'[^']*'|"[^"]*")*\)/g) || [];
    for (const rowStr of rowMatches) {
      registerRow(splitSqlValues(rowStr.slice(1, -1)));
    }
  }

  // パターン2: INSERT INTO badges ... SELECT ... WHERE NOT EXISTS
  const selectRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w*[`"]?[\s\S]*?SELECT\s+([\s\S]*?)\s+WHERE\s+NOT\s+EXISTS[\s\S]*?;/gi;
  let sMatch;
  while ((sMatch = selectRegex.exec(cleanSql)) !== null) {
    registerRow(splitSqlValues(sMatch[1]));
  }

  return badgeMap;
}

// ★【追加】DBの user_badges とも連動させる同期関数（並列取得済みレスポンスから統合）
function mergeUserBadgesToLocalStorage(data, badgeSqlMap) {
  if (data && data.status === "ok" && Array.isArray(data.badges)) {
    const saved = JSON.parse(localStorage.getItem("collectedStamps") || "{}");
    let isUpdated = false;

    data.badges.forEach(row => {
      const idStr = String(row.spot_id);
      const sqlBadge = badgeSqlMap[idStr];
      if (!saved[idStr] || !saved[idStr].isCollected) {
        saved[idStr] = {
          isCollected: true,
          date: row.earned_date || "獲得済み",
          name: sqlBadge?.name || "",
          imagePath: sqlBadge?.imagePath || "",
          icon: sqlBadge?.icon || "🏅"
        };
        isUpdated = true;
      }
    });

    if (isUpdated) {
      localStorage.setItem("collectedStamps", JSON.stringify(saved));
    }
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

  const saved = JSON.parse(localStorage.getItem("collectedStamps") || "{}");

  const baseStamps = [
    {"id":1,"categoryId":1,"name":"神戸ポートタワー","shortArea":"港","icon":"🗼"},
    {"id":2,"categoryId":1,"name":"メリケンパーク","shortArea":"港","icon":"⚓"},
    {"id":3,"categoryId":1,"name":"神戸ハーバーランド umie","shortArea":"港","icon":"🛍️"},
    {"id":4,"categoryId":1,"name":"南京町","shortArea":"元町","icon":"🥟"},
    {"id":5,"categoryId":1,"name":"神戸旧居留地","shortArea":"元町","icon":"🏛️"},
    {"id":6,"categoryId":2,"name":"生田神社","shortArea":"三宮","icon":"⛩️"},
    {"id":7,"categoryId":2,"name":"風見鶏の館","shortArea":"北野","icon":"🐓"},
    {"id":8,"categoryId":2,"name":"神戸布引ハーブ園","shortArea":"新神戸","icon":"🌿"},
    {"id":9,"categoryId":4,"name":"神戸どうぶつ王国","shortArea":"ポートアイランド","icon":"🦜"},
    {"id":10,"categoryId":3,"name":"摩耶山 掬星台","shortArea":"摩耶","icon":"🌃"},
    {"id":11,"categoryId":3,"name":"六甲ガーデンテラス","shortArea":"六甲","icon":"🌄"},
    {"id":12,"categoryId":3,"name":"有馬温泉","shortArea":"有馬","icon":"♨️"},
    {"id":13,"categoryId":4,"name":"神戸須磨シーワールド","shortArea":"須磨","icon":"🐋"},
    {"id":14,"categoryId":4,"name":"王子動物園","shortArea":"灘","icon":"🐼"},
    {"id":15,"categoryId":4,"name":"灘浜サイエンススクエア","shortArea":"灘","icon":"🔬"},
    {"id":16,"categoryId":1,"name":"神戸海洋博物館","shortArea":"港","icon":"🚢"},
    {"id":17,"categoryId":2,"name":"萌黄の館","shortArea":"北野","icon":"🏡"},
    {"id":18,"categoryId":2,"name":"ラインの館","shortArea":"北野","icon":"🏠"},
    {"id":19,"categoryId":2,"name":"うろこの家・展望ギャラリー","shortArea":"北野","icon":"🏰"},
    {"id":20,"categoryId":2,"name":"英国館","shortArea":"北野","icon":"🇬🇧"},
    {"id":21,"categoryId":2,"name":"ベンの家","shortArea":"北野","icon":"🦌"},
    {"id":22,"categoryId":2,"name":"洋館長屋（仏蘭西館）","shortArea":"北野","icon":"🇫🇷"},
    {"id":23,"categoryId":2,"name":"山手八番館","shortArea":"北野","icon":"🪑"},
    {"id":24,"categoryId":2,"name":"北野外国人倶楽部","shortArea":"北野","icon":"🌍"},
    {"id":25,"categoryId":2,"name":"坂の上の異人館","shortArea":"北野","icon":"🏯"},
    {"id":26,"categoryId":2,"name":"神戸トリックアート 不思議な領事館","shortArea":"北野","icon":"🎨"},
    {"id":27,"categoryId":2,"name":"神戸北野美術館","shortArea":"北野","icon":"🖼️"},
    {"id":28,"categoryId":2,"name":"香りの家オランダ館","shortArea":"北野","icon":"🌷"},
    {"id":29,"categoryId":2,"name":"デンマーク館","shortArea":"北野","icon":"🇩🇰"},
    {"id":30,"categoryId":2,"name":"ウィーン・オーストリアの家","shortArea":"北野","icon":"🎻"},
    {"id":31,"categoryId":2,"name":"KOTO no HAKO KOBE","shortArea":"新神戸","icon":"🎭"},
    {"id":32,"categoryId":1,"name":"アトア（átoa）","shortArea":"港","icon":"🐠"},
    {"id":33,"categoryId":3,"name":"市章山","shortArea":"山麓","icon":"🏔️"},
    {"id":34,"categoryId":3,"name":"錨山","shortArea":"山麓","icon":"⚓"},
    {"id":35,"categoryId":3,"name":"堂徳山","shortArea":"山麓","icon":"🌲"},
    {"id":36,"categoryId":4,"name":"バンドー神戸青少年科学館","shortArea":"ポートアイランド","icon":"🪐"},
    {"id":37,"categoryId":1,"name":"ハーバーランドmozaiku","shortArea":"港","icon":"🎡"},
    {"id":38,"categoryId":1,"name":"ハーバーセンター","shortArea":"港","icon":"🛍️"},
    {"id":39,"categoryId":1,"name":"プロメナ神戸","shortArea":"港","icon":"🛍️"}
  ];

  appData = {
    categories: [
      { id: 1, name: "ウォーターフロント" },
      { id: 2, name: "北野・三宮" },
      { id: 3, name: "六甲・有馬" },
      { id: 4, name: "灘・ベイエリア" }
    ],
    stamps: baseStamps.map(stamp => {
      const idStr = String(stamp.id);
      const hit = saved[idStr];
      // ★【追加】badge.sql から該当IDの情報を取得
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
      // ★【修正】万が一 .png が見つからない場合でも絵文字アイコン（stamp.icon）を表示するフォールバックを追加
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