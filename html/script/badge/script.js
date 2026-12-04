let appData = null;
let activeCategoryId = "all";

// 1. データ取得（初期はすべて未獲得・バッジなし。クイズ成功で保存された分だけ .png バッジを表示）
function loadData() {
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
      const hit = saved[String(stamp.id)];
      if (hit && hit.isCollected) {
        return {
          ...stamp,
          isCollected: true,
          date: hit.date || "獲得済み"
        };
      }
      return stamp;
    })
  };

  renderApp();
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
    if (stamp.isCollected && stamp.badgeImg) {
      html += `
        <div class="bg-white rounded-xl p-2.5 flex flex-col items-center justify-between text-center shadow-sm border border-emerald-100/90 relative overflow-hidden group hover:shadow-md transition active:scale-95 animate-fade-in">
          <span class="absolute top-1.5 right-1.5 text-[10px] font-semibold px-1 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/50">${stamp.shortArea}</span>
          <div class="w-12 h-12 rounded-full bg-emerald-50/60 border-2 border-emerald-500/80 flex items-center justify-center shadow-inner relative mt-1 overflow-hidden p-1">
            <img src="${stamp.badgeImg}" alt="${stamp.name} バッジ" class="w-full h-full object-contain select-none group-hover:scale-110 transition-transform" />
            <div class="absolute inset-0 rounded-full stamp-shine pointer-events-none"></div>
          </div>
          <div class="mt-1.5 w-full">
            <span class="text-xs font-bold text-slate-800 block truncate">${stamp.name}</span>
            <span class="text-[10px] text-emerald-600 font-medium scale-90 block mt-0.5">${stamp.date}</span>
          </div>
        </div>`;
    } else {
      html += `
        <div class="bg-slate-100/70 border-2 border-dashed border-slate-300 rounded-xl p-2.5 flex flex-col items-center justify-between text-center min-h-[110px] relative animate-fade-in">
          <span class="absolute top-1.5 right-1.5 text-[10px] font-medium px-1 py-0.5 rounded bg-slate-200/60 text-slate-500">${stamp.shortArea}</span>
          <div class="w-11 h-11 rounded-full bg-slate-200/70 flex items-center justify-center text-slate-400 mt-1">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <rect height="10" rx="2" width="14" x="5" y="11"></rect><circle cx="12" cy="16" r="1.5"></circle><path d="M8 11V7a4 4 0 018 0v4"></path>
            </svg>
          </div>
          <div class="mt-1 w-full">
            <span class="text-xs font-medium text-slate-600 block truncate">${stamp.name}</span>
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

document.head.insertAdjacentHTML("beforeend", "<style>.animate-fade-in { animation: fadeIn 0.3s ease-out; } @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }</style>");
loadData();