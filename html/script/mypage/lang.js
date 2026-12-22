(function () {
  const translations = {
    ja: {
      progress_coins_label: "観コレコイン",
      progress_today: "本日{n}箇所クリア",
      progress_stage: "次は{n}箇所（あと{left}箇所）",
      progress_all: "本日の全ステージ達成！",
      progress_streak: "{n}日連続クリア",
      progress_milestone: "次の目標は{n}日",
      progress_conquests: "制覇一覧",
      progress_none: "まだありません",
      progress_max: "最大レベル到達",
      progress_next: "次のレベルまであと {xp} XP",
      progress_avatar: "現在のアバター",
      progress_dress: "アバターを着せ替える",
      progress_nav: "アバター",
      progress_rank: "ランキングを表示する",
      plan_title: "今日の観光プラン",
      plan_desc: "出発・終了時刻と行きたい場所を選ぶと、昼食・夕食をはさんだ時刻つき行程を組み立てます。未獲得バッジのスポットを優先して埋めます。",
      plan_start: "出発",
      plan_end: "終了",
      plan_lunch: "昼食",
      plan_dinner: "夕食",
      plan_transport: "移動手段",
      plan_transport_walk: "徒歩",
      plan_transport_bike: "自転車",
      plan_transport_car: "車",
      plan_transit: "電車・バス",
      plan_want_label: "行きたい場所（検索して追加）",
      plan_search_placeholder: "スポット名・カテゴリで検索",
      plan_make: "プランを作る",
      plan_unvisited_title: "まだ回っていないスポット",
      plan_loading: "読み込み中...",
      plan_more: "未訪問スポットをすべて見る",
      plan_not_found: "見つかりませんでした。",
      plan_all_visited: "すべてのスポットを回りました。",
      plan_load_failed: "スポットを読み込めませんでした。",
      plan_badge_acquired: "バッジ獲得済み",
      plan_badge_target: "未獲得バッジ対象",
      plan_unvisited_chip: "未訪問",
      plan_meal_free: "（自由にどうぞ）",
      plan_result_loading: "スポットを読み込み中です。少し待ってからもう一度押してください。",
      plan_result_none: "この時間では回れるスポットがありませんでした。終了時刻を遅くしてみてください。",
      plan_result_meta: "{start}〜{end} ・ {count}スポット ・ 新規バッジ見込み {badges}個 ・ 移動手段：{transport}（移動・滞在は目安、営業時間は各自確認）",
      plan_travel_meta: "移動 約{min}分（{label}の目安）",
      plan_missed: "時間内に入らなかった行きたい場所：{names}。終了時刻を遅くするか、行きたい場所を減らしてみてください。",
      plan_view_map: "地図で見る",
      // 共通・ナビゲーション
      app_title: "観コレ",
      nav_map: "マップ",
      nav_stamp_history: "スタンプ帳",
      nav_mypage: "マイページ",
      btn_back: "戻る",
      btn_open: "開く",
      btn_close: "閉じる",

      // マイページ・アカウント関連
      page_title_mypage: "マイページ - 観コレ",
      mypage_title: "マイページ",
      guest_user: "ゲストユーザー",
      not_linked: "未連携",
      linked: "Google連携済み",
      switch_account: "アカウント切替",
      link_account: "Google連携",
      logout: "ログアウト",
      spot_admin: "スポット管理",

      // エリア一覧
      area1_num: "第1エリア",
      area1_name: "三宮・元町エリア",
      area2_num: "第2エリア",
      area2_name: "北野異人館街エリア",
      area3_num: "第3エリア",
      area3_name: "メリケンパーク・ハーバーランド",
      area4_num: "第4エリア",
      area4_name: "有馬温泉エリア",
      area5_num: "第5エリア",
      area5_name: "六甲山・摩耶山エリア",
      area6_num: "第6エリア",
      area6_name: "灘五郷・東灘エリア",
      area7_num: "第7エリア",
      area7_name: "兵庫・長田・須磨・舞子エリア",

      // クイズ結果・詳細
      pass_badge: "合格",
      unattempted_badge: "未挑戦",
      q_correct_suffix: "◯ 正解",
      q_wrong_suffix: "✕ 不正解",
      score_label: "得点:",
      pts_suffix: "点",
      achieved_suffix: "回達成",
      taken_suffix: "回受験",

      // マップ画面（map.html）
      page_title_map: "マップ - 観コレ",
      map_search_placeholder: "スポット名・エリアで検索...",
      btn_start_quiz: "クイズに挑戦する",
      btn_spot_detail: "詳細を見る",
      filter_all: "すべて",

      // スタンプ履歴・バッジ画面（badge.html）
      page_title_badge: "スタンプ帳 - 観コレ",
      badge_title: "スタンプ帳",
      stamp_book_title: "観コレ スタンプ帳",
      stamp_hero_sub: "スポットを訪れて全問正解するとバッジが貯まります",
      stamp_locked: "未獲得",
      stamp_unlocked: "獲得済み",
      badge_count_label: "獲得バッジ数",
      terms_of_service: "利用規約",
      privacy_policy: "プライバシーポリシー",
      ranking_view: "ランキングを見る"
    },
    en: {
      progress_coins_label: "Kankore Coins",
      progress_today: "Spots cleared today: {n}",
      progress_stage: "Next stage: {n} ({left} remaining)",
      progress_all: "All daily stages achieved!",
      progress_streak: "Clear streak (days): {n}",
      progress_milestone: "Next milestone: {n} days",
      progress_conquests: "Conquests",
      progress_none: "None yet",
      progress_max: "Max level reached",
      progress_next: "{xp} XP to the next level",
      progress_avatar: "Current avatar",
      progress_dress: "Change outfit",
      progress_nav: "Avatar",
      progress_rank: "View rankings",
      plan_title: "Today's Sightseeing Plan",
      plan_desc: "Choose start and end times and the places you want to visit, and a timed itinerary with lunch and dinner breaks will be built for you, prioritizing spots whose badges you have not earned yet.",
      plan_start: "Start",
      plan_end: "End",
      plan_lunch: "Lunch",
      plan_dinner: "Dinner",
      plan_transport: "Transport",
      plan_transport_walk: "Walking",
      plan_transport_bike: "Bicycle",
      plan_transport_car: "Car",
      plan_transit: "Train / Bus",
      plan_want_label: "Places you want to visit (search to add)",
      plan_search_placeholder: "Search by spot name or category",
      plan_make: "Create plan",
      plan_unvisited_title: "Spots you have not visited yet",
      plan_loading: "Loading...",
      plan_more: "Show all unvisited spots",
      plan_not_found: "No matches found.",
      plan_all_visited: "You have visited every spot.",
      plan_load_failed: "Could not load spots.",
      plan_badge_acquired: "Badge earned",
      plan_badge_target: "Badge not yet earned",
      plan_unvisited_chip: "Not visited",
      plan_meal_free: "(free time)",
      plan_result_loading: "Spots are still loading. Wait a moment and press the button again.",
      plan_result_none: "No spots fit into this time range. Try a later end time.",
      plan_result_meta: "{start} - {end} · {count} spots · about {badges} new badges · transport: {transport} (travel and stay times are estimates; please check opening hours yourself)",
      plan_travel_meta: "Travel about {min} min (by {label}, estimate)",
      plan_missed: "Places that did not fit in the time: {names}. Try a later end time or fewer places.",
      plan_view_map: "View on map",
      // Common & Navigation
      app_title: "Landmark Collection",
      nav_map: "Map",
      nav_stamp_history: "Stamp Book",
      nav_mypage: "My Page",
      btn_back: "Back",
      btn_open: "Open",
      btn_close: "Close",

      // My Page & Account
      page_title_mypage: "My Page - Landmark Collection",
      mypage_title: "My Page",
      guest_user: "Guest User",
      not_linked: "Not Linked",
      linked: "Google Linked",
      switch_account: "Switch Account",
      link_account: "Link Google",
      logout: "Log Out",
      spot_admin: "Spot Management",

      // Areas
      area1_num: "Area 1",
      area1_name: "Sannomiya & Motomachi Area",
      area2_num: "Area 2",
      area2_name: "Kitano Ijinkan Street Area",
      area3_num: "Area 3",
      area3_name: "Meriken Park & Harborland",
      area4_num: "Area 4",
      area4_name: "Arima Onsen Area",
      area5_num: "Area 5",
      area5_name: "Mt. Rokko & Mt. Maya Area",
      area6_num: "Area 6",
      area6_name: "Nada Sake District & Higashinada",
      area7_num: "Area 7",
      area7_name: "Hyogo, Nagata, Suma & Maiko",

      // Quiz Results
      pass_badge: "Passed",
      unattempted_badge: "Not Attempted",
      q_correct_suffix: "◯ Correct",
      q_wrong_suffix: "✕ Incorrect",
      score_label: "Score:",
      pts_suffix: " pts",
      achieved_suffix: "x Achieved",
      taken_suffix: "x Taken",

      // Map Page
      page_title_map: "Map - Landmark Collection",
      map_search_placeholder: "Search by spot or area...",
      btn_start_quiz: "Take Quiz",
      btn_spot_detail: "View Details",
      filter_all: "All",

      // Stamp / Badge Page
      page_title_badge: "Stamp Book - Landmark Collection",
      badge_title: "Stamp Book",
      stamp_book_title: "Landmark Collection Stamp Book",
      stamp_hero_sub: "Answer all quiz questions correctly at each spot to earn stamps",
      stamp_locked: "Locked",
      stamp_unlocked: "Collected",
      badge_count_label: "Badges Earned",
      terms_of_service: "Terms of Service",
      privacy_policy: "Privacy Policy",
      ranking_view: "View Ranking"
    },
    zh: {
      progress_coins_label: "观光收藏币",
      progress_today: "今日通关{n}处",
      progress_stage: "下一阶段：{n}处（还差{left}处）",
      progress_all: "今日所有阶段已达成！",
      progress_streak: "连续通关{n}天",
      progress_milestone: "下一个目标：{n}天",
      progress_conquests: "已征服",
      progress_none: "暂无",
      progress_max: "已达到最高等级",
      progress_next: "距下一级还差 {xp} XP",
      progress_avatar: "当前头像",
      progress_dress: "更换装扮",
      progress_nav: "虚拟形象",
      progress_rank: "查看排行榜",
      plan_title: "今日观光计划",
      plan_desc: "选择出发、结束时间和想去的地方后，将为您制定包含午餐和晚餐的时间行程，并优先安排尚未获得徽章的景点。",
      plan_start: "出发",
      plan_end: "结束",
      plan_lunch: "午餐",
      plan_dinner: "晚餐",
      plan_transport: "交通方式",
      plan_transport_walk: "步行",
      plan_transport_bike: "自行车",
      plan_transport_car: "汽车",
      plan_transit: "电车/巴士",
      plan_want_label: "想去的地方（搜索添加）",
      plan_search_placeholder: "按景点名或类别搜索",
      plan_make: "制定计划",
      plan_unvisited_title: "尚未游览的景点",
      plan_loading: "加载中...",
      plan_more: "查看全部未访问景点",
      plan_not_found: "未找到。",
      plan_all_visited: "所有景点都已游览完毕。",
      plan_load_failed: "景点加载失败。",
      plan_badge_acquired: "已获得徽章",
      plan_badge_target: "尚未获得徽章",
      plan_unvisited_chip: "未访问",
      plan_meal_free: "（自由活动）",
      plan_result_loading: "景点加载中，请稍等片刻后再次点击。",
      plan_result_none: "该时间段内没有可游览的景点，请尝试延后结束时间。",
      plan_result_meta: "{start}〜{end}・{count}个景点・预计新增徽章{badges}个・交通方式：{transport}（交通和停留时间仅供参考，请自行确认营业时间）",
      plan_travel_meta: "交通约{min}分钟（{label}参考）",
      plan_missed: "未能安排进时间内的想去地点：{names}。请延后结束时间或减少想去的地点。",
      plan_view_map: "在地图上查看",
      // 通用与导航
      app_title: "観コレ",
      nav_map: "地图",
      nav_stamp_history: "印章册",
      nav_mypage: "个人中心",
      btn_back: "返回",
      btn_open: "展开",
      btn_close: "收起",

      // 个人中心与账号
      page_title_mypage: "个人中心 - 観コレ",
      mypage_title: "个人中心",
      guest_user: "游客用户",
      not_linked: "未绑定",
      linked: "已绑定 Google",
      switch_account: "切换账号",
      link_account: "绑定 Google",
      logout: "退出登录",
      spot_admin: "景点管理",

      // 区域列表
      area1_num: "第1区域",
      area1_name: "三宫・元町区域",
      area2_num: "第2区域",
      area2_name: "北野异人馆街区域",
      area3_num: "第3区域",
      area3_name: "美利坚公园・临海乐园",
      area4_num: "第4区域",
      area4_name: "有马温泉区域",
      area5_num: "第5区域",
      area5_name: "六甲山・摩耶山区域",
      area6_num: "第6区域",
      area6_name: "滩五乡・东滩区域",
      area7_num: "第7区域",
      area7_name: "兵库・长田・须磨・舞子区域",

      // 问答结果
      pass_badge: "合格",
      unattempted_badge: "未挑战",
      q1_correct: "Q1 ◯ 正确",
      q_correct_suffix: "◯ 正确",
      q_wrong_suffix: "✕ 错误",
      score_label: "得分:",
      pts_suffix: "分",
      achieved_suffix: "次达成",
      taken_suffix: "次参加",

      // 地图页面
      page_title_map: "地图 - 観コレ",
      map_search_placeholder: "按景点或区域搜索...",
      btn_start_quiz: "开始问答",
      btn_spot_detail: "查看详情",
      filter_all: "全部",

      // 印章记录页面
      page_title_badge: "印章册 - 観コレ",
      badge_title: "印章册",
      stamp_book_title: "观光印章册",
      stamp_hero_sub: "在各景点全部答对问答即可获得印章（徽章）",
      stamp_locked: "未获得",
      stamp_unlocked: "已获得",
      badge_count_label: "已获徽章数",
      terms_of_service: "服务条款",
      privacy_policy: "隐私政策",
      ranking_view: "查看排行榜"
    }
  };

  translations.ko = {
    ...translations.ja,
      progress_coins_label: "간코레 코인",
      progress_today: "오늘 {n}곳 클리어",
      progress_stage: "다음 단계: {n}곳 ({left}곳 남음)",
      progress_all: "오늘의 모든 단계 달성!",
      progress_streak: "{n}일 연속 클리어",
      progress_milestone: "다음 목표: {n}일",
      progress_conquests: "정복 목록",
      progress_none: "아직 없습니다",
      progress_max: "최고 레벨 달성",
      progress_next: "다음 레벨까지 {xp} XP 남음",
      progress_avatar: "현재 아바타",
      progress_dress: "아바타 옷 갈아입기",
      progress_nav: "아바타",
      progress_rank: "순위 보기",
      plan_title: "오늘의 관광 플랜",
      plan_desc: "출발·종료 시간과 가고 싶은 장소를 선택하면 점심·저녁을 포함한 시간표 일정을 만들어 드립니다. 아직 획득하지 못한 배지의 장소를 우선적으로 채웁니다.",
      plan_start: "출발",
      plan_end: "종료",
      plan_lunch: "점심",
      plan_dinner: "저녁",
      plan_transport: "이동 수단",
      plan_transport_walk: "도보",
      plan_transport_bike: "자전거",
      plan_transport_car: "자동차",
      plan_transit: "전철·버스",
      plan_want_label: "가고 싶은 장소 (검색해서 추가)",
      plan_search_placeholder: "장소명·카테고리로 검색",
      plan_make: "플랜 만들기",
      plan_unvisited_title: "아직 방문하지 않은 장소",
      plan_loading: "불러오는 중...",
      plan_more: "방문하지 않은 장소 모두 보기",
      plan_not_found: "찾을 수 없습니다.",
      plan_all_visited: "모든 장소를 방문했습니다.",
      plan_load_failed: "장소를 불러오지 못했습니다.",
      plan_badge_acquired: "배지 획득 완료",
      plan_badge_target: "미획득 배지 대상",
      plan_unvisited_chip: "미방문",
      plan_meal_free: "(자유롭게 보내세요)",
      plan_result_loading: "장소를 불러오는 중입니다. 잠시 후 다시 눌러 주세요.",
      plan_result_none: "이 시간대에는 방문할 수 있는 장소가 없습니다. 종료 시간을 늦춰 보세요.",
      plan_result_meta: "{start}~{end} · {count}곳 · 신규 배지 {badges}개 예상 · 이동 수단: {transport} (이동·체류 시간은 기준이며 영업시간은 직접 확인하세요)",
      plan_travel_meta: "이동 약 {min}분 ({label} 기준)",
      plan_missed: "시간 안에 들어가지 못한 장소: {names}. 종료 시간을 늦추거나 장소를 줄여 보세요.",
      plan_view_map: "지도에서 보기",
  };

  window.progressText = function (key, lang) {
    const dict = translations[lang === "zh-CN" ? "zh" : lang];
    return dict?.[key] ?? window.t(key);
  };

  window.getCurrentLang = function () {
    return localStorage.getItem("app_lang") || "ja";
  };

  window.t = function (key) {
    const lang = window.getCurrentLang();
    const dict = translations[lang] || translations.ja;
    return dict[key] || translations.ja[key] || key;
  };

  window.getLocalizedField = function (item, baseField) {
    if (!item) return "";
    const lang = window.getCurrentLang();
    return item[`${baseField}_${lang}`] || item[`${baseField}_ja`] || item[baseField] || "";
  };

  // アカウント欄（#profileCard）の動的テキストを現在の言語に変換する専用関数
  function syncProfileCardLanguage(lang) {
    const dict = translations[lang] || translations.ja;

    // 1. ユーザー名（「ゲストユーザー」の場合のみ翻訳、Googleアカウント名はそのまま維持）
    const userNameEl = document.getElementById("userName");
    if (userNameEl) {
      const text = userNameEl.textContent.trim();
      if (["ゲストユーザー", "Guest User", "游客用户"].includes(text)) {
        userNameEl.textContent = dict.guest_user;
      }
    }

    // 2. メールアドレス欄（「未連携」の場合のみ翻訳）
    const userEmailEl = document.getElementById("userEmail");
    if (userEmailEl) {
      const text = userEmailEl.textContent.trim();
      if (["未連携", "Not Linked", "未绑定"].includes(text)) {
        userEmailEl.textContent = dict.not_linked;
      }
    }

    // 3. 連携ステータスバッジ（「未連携」または「Google連携済み」を翻訳）
    const linkBadge = document.getElementById("linkStatusBadge");
    if (linkBadge) {
      const text = linkBadge.textContent.trim();
      if (["未連携", "Not Linked", "未绑定"].includes(text)) {
        linkBadge.textContent = dict.not_linked;
      } else if (["Google連携済み", "Google Linked", "已绑定 Google", "連携済み"].includes(text)) {
        linkBadge.textContent = dict.linked;
      }
    }

    // 4. アカウント切替・連携ボタン
    const switchBtn = document.getElementById("switchGoogleAccountBtn");
    if (switchBtn) {
      const text = switchBtn.textContent.trim();
      if (["アカウント切替", "Switch Account", "切换账号"].includes(text)) {
        switchBtn.textContent = dict.switch_account;
      } else if (["Google連携", "Googleと連携", "Link Google", "绑定 Google"].includes(text)) {
        switchBtn.textContent = dict.link_account;
      }
    }

    // 5. ログアウトボタン
    const logoutBtn = document.getElementById("logoutGoogleBtn");
    if (logoutBtn) {
      logoutBtn.textContent = dict.logout;
    }
  }

  window.applyLanguage = function (lang) {
    const dict = translations[lang] || translations.ja;
    document.documentElement.lang = lang;
    localStorage.setItem("app_lang", lang);

    // data-i18n 属性を持つ全要素を置換
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) {
        el.textContent = dict[key];
      }
    });

    // input の placeholder を置換
    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      const key = el.getAttribute("data-i18n-placeholder");
      if (dict[key]) {
        el.setAttribute("placeholder", dict[key]);
      }
    });

    // アカウントカード内の動的テキストを同期
    syncProfileCardLanguage(lang);

    // 開閉ボタン（解除 / 閉じる）を同期
    document.querySelectorAll(".area-item").forEach(function (item) {
      const btn = item.querySelector(".toggle-btn");
      if (btn) {
        btn.textContent = item.classList.contains("is-open") ? dict.btn_close : dict.btn_open;
      }
    });

    // ドロップダウンの選択中マークを更新
    document.querySelectorAll(".lang-option").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-lang") === lang);
    });

    window.dispatchEvent(new CustomEvent("languageChanged", { detail: { lang: lang } }));
  };

  function initLanguageMenu() {
    const langBtn = document.getElementById("lang-btn");
    const langDropdown = document.getElementById("lang-dropdown");
    const langOptions = document.querySelectorAll(".lang-option");

    if (langBtn && langDropdown) {
      langBtn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        const isOpen = langDropdown.classList.toggle("is-open");
        langBtn.setAttribute("aria-expanded", String(isOpen));
      });

      langDropdown.addEventListener("click", function (e) {
        e.stopPropagation();
      });

      document.addEventListener("click", function () {
        langDropdown.classList.remove("is-open");
        langBtn.setAttribute("aria-expanded", "false");
      });

      langOptions.forEach(function (btn) {
        btn.addEventListener("click", function () {
          window.applyLanguage(btn.getAttribute("data-lang"));
          langDropdown.classList.remove("is-open");
          langBtn.setAttribute("aria-expanded", "false");
        });
      });
    }

    // ログイン処理（script.js）が後から #profileCard の中身を書き換えた瞬間に自動翻訳する監視設定
    const profileCard = document.getElementById("profileCard");
    if (profileCard && window.MutationObserver) {
      let isSyncing = false;
      const observer = new MutationObserver(function () {
        if (isSyncing) return;
        isSyncing = true;
        syncProfileCardLanguage(window.getCurrentLang());
        setTimeout(function () {
          isSyncing = false;
        }, 0);
      });
      observer.observe(profileCard, { childList: true, subtree: true, characterData: true });
    }

    window.applyLanguage(window.getCurrentLang());
  }
  const origToggleArea = window.toggleArea;
  window.toggleArea = function (btn) {
    if (typeof origToggleArea === "function") {
      origToggleArea(btn);
    } else {
      const item = btn.closest(".area-item");
      if (item) item.classList.toggle("is-open");
    }
    const item = btn.closest(".area-item");
    if (item) {
      btn.textContent = item.classList.contains("is-open") ? window.t("btn_close") : window.t("btn_open");
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLanguageMenu);
  } else {
    initLanguageMenu();
  }
})();