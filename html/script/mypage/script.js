function getMypageLang() {
  const raw = new URLSearchParams(window.location.search).get("lang")
    || localStorage.getItem("kobe_language")
    || localStorage.getItem("app_lang")
    || "ja";
  if (raw === "zh-CN") return "zh";
  return raw;
}

function getToggleButtonLabels(lang) {
  const map = {
    ja: { open: "開く", close: "閉じる" },
    en: { open: "Open", close: "Close" },
    zh: { open: "展开", close: "关闭" },
    ko: { open: "펼치기", close: "접기" },
  };
  return map[lang] || map.ja;
}

function toggleArea(button) {
  const areaItem = button.closest(".area-item");
  if (!areaItem) return;

  const details = areaItem.querySelector(".area-details");
  const isOpen = areaItem.classList.toggle("is-open");

  if (details) {
   details.style.display = isOpen ? "block" : "none";
  }

  const btnLabels = getToggleButtonLabels(getMypageLang());
  button.textContent = isOpen ? btnLabels.close : btnLabels.open;
}

function getProfileEditLabels(lang) {
  const map = {
    ja: {
      editBtn: "表示名を変更",
      saveBtn: "保存",
      savingBtn: "保存中…",
      cancelBtn: "キャンセル",
      placeholder: "新しい表示名（50文字以内）",
      updated: "変更しました",
      emptyErr: "表示名を入力してください",
      tooLongErr: "50文字以内で入力してください",
      invalidErr: "使用できない文字が含まれています",
      failErr: "表示名の変更に失敗しました",
    },
    en: {
      editBtn: "Edit Name",
      saveBtn: "Save",
      savingBtn: "Saving...",
      cancelBtn: "Cancel",
      placeholder: "New display name (max 50 chars)",
      updated: "Updated",
      emptyErr: "Please enter a display name",
      tooLongErr: "Must be 50 characters or fewer",
      invalidErr: "Contains invalid characters",
      failErr: "Failed to update display name",
    },
    zh: {
      editBtn: "修改显示名称",
      saveBtn: "保存",
      savingBtn: "保存中…",
      cancelBtn: "取消",
      placeholder: "新显示名称（50字以内）",
      updated: "已修改",
      emptyErr: "请输入显示名称",
      tooLongErr: "请输入50字以内",
      invalidErr: "包含无效字符",
      failErr: "修改显示名称失败",
    },
    ko: {
      editBtn: "표시 이름 변경",
      saveBtn: "저장",
      savingBtn: "저장 중…",
      cancelBtn: "취소",
      placeholder: "새 표시 이름 (50자 이내)",
      updated: "변경되었습니다",
      emptyErr: "표시 이름을 입력하세요",
      tooLongErr: "50자 이내로 입력하세요",
      invalidErr: "사용할 수 없는 문자가 포함되어 있습니다",
      failErr: "표시 이름 변경에 실패했습니다",
    },
  };
  return map[lang] || map.ja;
}

function applyProfileEditLanguage() {
  const l = getProfileEditLabels(getMypageLang());
  const editBtn = document.getElementById("editNameBtn");
  const saveBtn = document.getElementById("saveNameBtn");
  const cancelBtn = document.getElementById("cancelNameBtn");
  const input = document.getElementById("editNameInput");

  if (editBtn && editBtn.textContent !== l.editBtn) editBtn.textContent = l.editBtn;
  if (saveBtn && !saveBtn.disabled && saveBtn.textContent !== l.saveBtn) saveBtn.textContent = l.saveBtn;
  if (cancelBtn && cancelBtn.textContent !== l.cancelBtn) cancelBtn.textContent = l.cancelBtn;
  if (input && input.getAttribute("placeholder") !== l.placeholder) {
    input.setAttribute("placeholder", l.placeholder);
  }
}

function getDeleteAccountLabels(lang) {
  const map = {
    ja: {
      deleteBtn: "アカウントを削除",
      warning: "解答履歴とバッジを含むすべてのデータが完全に削除され、元に戻せません。",
      confirmBtn: "本当に削除する",
      deletingBtn: "削除中…",
      cancelBtn: "キャンセル",
      failErr: "アカウントの削除に失敗しました",
    },
    en: {
      deleteBtn: "Delete Account",
      warning: "All data, including quiz history and badges, will be permanently deleted and cannot be undone.",
      confirmBtn: "Delete Permanently",
      deletingBtn: "Deleting...",
      cancelBtn: "Cancel",
      failErr: "Failed to delete account",
    },
    zh: {
      deleteBtn: "删除账号",
      warning: "包括答题记录和徽章在内的所有数据将被永久删除，无法恢复。",
      confirmBtn: "确认永久删除",
      deletingBtn: "删除中…",
      cancelBtn: "取消",
      failErr: "删除账号失败",
    },
    ko: {
      deleteBtn: "계정 삭제",
      warning: "퀴즈 기록과 배지를 포함한 모든 데이터가 영구 삭제되며 복구할 수 없습니다.",
      confirmBtn: "영구 삭제하기",
      deletingBtn: "삭제 중…",
      cancelBtn: "취소",
      failErr: "계정 삭제에 실패했습니다",
    },
  };
  return map[lang] || map.ja;
}

function applyDeleteAccountLanguage() {
  const l = getDeleteAccountLabels(getMypageLang());
  const delBtn = document.getElementById("deleteAccountBtn");
  const warnEl = document.getElementById("deleteAccountWarningText");
  const confirmBtn = document.getElementById("confirmDeleteAccountBtn");
  const cancelBtn = document.getElementById("cancelDeleteAccountBtn");

  if (delBtn && delBtn.textContent !== l.deleteBtn) delBtn.textContent = l.deleteBtn;
  if (warnEl && warnEl.textContent !== l.warning) warnEl.textContent = l.warning;
  if (confirmBtn && !confirmBtn.disabled && confirmBtn.textContent !== l.confirmBtn) confirmBtn.textContent = l.confirmBtn;
  if (cancelBtn && cancelBtn.textContent !== l.cancelBtn) cancelBtn.textContent = l.cancelBtn;
}

async function updateCurrentUserUI() {
  const nameEl = document.getElementById("userName");
  const emailEl = document.getElementById("userEmail");
  const badgeEl = document.getElementById("linkStatusBadge");
  const logoutBtn = document.getElementById("logoutGoogleBtn");
  const deleteAccountBtn = document.getElementById("deleteAccountBtn");
  const deleteConfirmBox = document.getElementById("deleteAccountConfirmBox");
  const editNameBtn = document.getElementById("editNameBtn");
  const editNameForm = document.getElementById("editNameForm");
  const avatarImg = document.getElementById("userAvatarImg");
  const defaultSvg = document.getElementById("defaultAvatarSvg");

  try {
    const res = await fetch("/api/retarn.php", {
      credentials: "include",
      cache: "no-store",
    });
    const data = await res.json();

    if (data.isLinked && data.user) {
      if (nameEl) nameEl.textContent = data.user.name || "名前未設定";
      if (emailEl) emailEl.textContent = data.user.email || "";
      if (badgeEl) {
        badgeEl.textContent = "Googleアカウント連携中";
        badgeEl.style.backgroundColor = "#ecfdf5";
        badgeEl.style.color = "#059669";
      }
      if (logoutBtn) logoutBtn.style.display = "inline-flex";
      if (deleteAccountBtn) deleteAccountBtn.style.display = "inline-flex";
      if (editNameBtn) editNameBtn.style.display = "inline-flex";

      const photoUrl = data.user.picture || data.user.avatar || data.user.photoURL;
      if (photoUrl && avatarImg && defaultSvg) {
        avatarImg.src = photoUrl;
        avatarImg.style.display = "block";
        defaultSvg.style.display = "none";
      }
      return data.user;
    } else {
      if (nameEl) nameEl.textContent = "ゲストユーザー";
      if (emailEl) emailEl.textContent = "未連携";
      if (badgeEl) {
        badgeEl.textContent = "未連携";
        badgeEl.style.backgroundColor = "var(--surface-container-low, #eff4ff)";
        badgeEl.style.color = "var(--text-sub, #45464e)";
      }
      if (logoutBtn) logoutBtn.style.display = "none";
      if (deleteAccountBtn) deleteAccountBtn.style.display = "none";
      if (deleteConfirmBox) deleteConfirmBox.style.display = "none";
      if (editNameBtn) editNameBtn.style.display = "none";
      if (editNameForm) editNameForm.style.display = "none";
      if (avatarImg && defaultSvg) {
        avatarImg.style.display = "none";
        defaultSvg.style.display = "block";
      }
      return null;
    }
  } catch (err) {
    console.error("ログイン状態の取得に失敗しました:", err);
    if (nameEl) nameEl.textContent = "ゲストユーザー";
    if (emailEl) emailEl.textContent = "未連携";
    if (badgeEl) {
      badgeEl.textContent = "未連携";
      badgeEl.style.backgroundColor = "var(--surface-container-low, #eff4ff)";
      badgeEl.style.color = "var(--text-sub, #45464e)";
    }
    if (logoutBtn) logoutBtn.style.display = "none";
    if (deleteAccountBtn) deleteAccountBtn.style.display = "none";
    if (deleteConfirmBox) deleteConfirmBox.style.display = "none";
    if (editNameBtn) editNameBtn.style.display = "none";
    if (editNameForm) editNameForm.style.display = "none";
    return null;
  }
}

async function logoutAccount() {
  const confirmMsg = typeof KobeLanguage !== "undefined" && typeof KobeLanguage.text === "function"
    ? KobeLanguage.text("Googleアカウントの連携を解除してログアウトしますか？")
    : "Googleアカウントの連携を解除してログアウトしますか？";

  if (!confirm(confirmMsg)) {
    return;
  }

  const logoutBtn = document.getElementById("logoutGoogleBtn");
  if (logoutBtn) logoutBtn.disabled = true;

  try {
    const res = await fetch("/api/auth/logout.php", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    console.error("ログアウト処理に失敗しました:", err);
  } finally {
    localStorage.removeItem("linkedGoogleAccount");
    sessionStorage.clear();

    // 最初の index に戻る（ファイル名が index.html なら "/index.html" に変える）
    window.location.href = "/";
  }
}

const mypageProgressState = {
  user: null,
  summary: null,
  openPrefectures: new Set(),
  detailCache: new Map(),
  detailInFlight: new Set(),
  detailErrors: new Map(),
  genreSectionOpen: false,
  handlersInitialized: false,
};

const DEFAULT_MYPAGE_AVATAR_IMAGE = "assets/avatars/base_default.png";
const mypageAvatarState = {
  avatars: [],
  appliedCode: "base_default",
  previewCode: "base_default",
  saving: false,
  handlersInitialized: false,
};

const mypageItemState = {
  user: null,
  coinBalance: 0,
  items: [],
  activeEffects: [],
  busy: false,
  handlersInitialized: false,
};

const GACHA_COST_COIN = 100;
const mypageGachaState = {
  user: null,
  coinBalance: 0,
  drawing: false,
  ratesCache: null,
  handlersInitialized: false,
};

function localizeMypageText(value) {
  const str = String(value ?? "");
  if (!str) return "";
  if (typeof KobeLanguage !== "undefined" && typeof KobeLanguage.text === "function") {
    return KobeLanguage.text(str);
  }
  return str;
}

function getRegionLabel(regionJa, lang) {
  const regionMap = {
    ja: {
      "北海道": "北海道",
      "東北": "東北",
      "関東": "関東",
      "中部": "中部",
      "近畿": "近畿",
      "中国": "中国",
      "四国": "四国",
      "九州": "九州",
      "沖縄": "沖縄",
      "その他": "その他",
    },
    en: {
      "北海道": "Hokkaido",
      "東北": "Tohoku",
      "関東": "Kanto",
      "中部": "Chubu",
      "近畿": "Kinki",
      "中国": "Chugoku",
      "四国": "Shikoku",
      "九州": "Kyushu",
      "沖縄": "Okinawa",
      "その他": "Other",
    },
    zh: {
      "北海道": "北海道",
      "東北": "东北",
      "関東": "关东",
      "中部": "中部",
      "近畿": "近畿",
      "中国": "中国",
      "四国": "四国",
      "九州": "九州",
      "沖縄": "冲绳",
      "その他": "其他",
    },
    ko: {
      "北海道": "홋카이도",
      "東北": "도호쿠",
      "関東": "간토",
      "中部": "주부",
      "近畿": "긴키",
      "中国": "주고쿠",
      "四国": "시코쿠",
      "九州": "규슈",
      "沖縄": "오키나와",
      "その他": "기타",
    },
  };
  const dict = regionMap[lang] || regionMap.ja;
  return dict[regionJa] || localizeMypageText(regionJa);
}

function getMypageProgressLabels(lang) {
  const labels = {
    ja: {
      nationalTitle: "全国進捗サマリー",
      earnedSpotsLabel: "獲得スポット",
      correctQuizzesLabel: "達成クイズ",
      overallProgressLabel: "全体進捗（クイズ達成率）",
      prefListTitle: "都道府県別の進捗",
      prefCount: (n) => `${n}都道府県`,
      spotPill: (e, t) => `スポット ${e}/${t}`,
      genreSectionTitle: "ジャンル別（補助表示）",
      genreCountBadge: (n) => `${n}件`,
      open: "開く",
      close: "閉じる",
      pass: "合格",
      retry: "再挑戦",
      unattempted: "未挑戦",
      correct: "◯ 正解",
      wrong: "✕ 不正解",
      unanswered: "未解答",
      summary: (c, t) => `${t}問中${c}問正解（全${t}問）`,
      ratePill: (c, t, r) => `🎯 ${c}/${t}問 (${r}%)`,
      scoreDisplay: (s) => `得点：<span class="score-highlight">${s}点</span> / 100点`,
      achieved: (n) => `${n}回達成`,
      taken: (n) => `${n}回受験`,
      prefHeaderInfo: (name, t, c) => `${name}のスポットクイズ（全${t}問 / ${c}問達成）`,
      genreHeaderInfo: (name, t, c) => `${name}のクイズ（全${t}問 / ${c}問達成）`,
      empty: "スポット・クイズデータが登録されていません。",
      emptyDetail: "この都道府県のスポットは登録されていません。",
      loadingDetail: "スポット詳細を読み込み中…",
      detailError: "詳細の読み込みに失敗しました。",
      retryLoad: "再試行",
      loadError: "データの読み込みに失敗しました",
      reload: "再読み込み",
    },
    en: {
      nationalTitle: "National Progress Summary",
      earnedSpotsLabel: "Earned Spots",
      correctQuizzesLabel: "Completed Quizzes",
      overallProgressLabel: "Overall Progress (Quiz Completion)",
      prefListTitle: "Progress by Prefecture",
      prefCount: (n) => `${n} prefectures`,
      spotPill: (e, t) => `Spots ${e}/${t}`,
      genreSectionTitle: "By Category (Reference)",
      genreCountBadge: (n) => `${n}`,
      open: "Open",
      close: "Close",
      pass: "Passed",
      retry: "Retry",
      unattempted: "Not Taken",
      correct: "◯ Correct",
      wrong: "✕ Wrong",
      unanswered: "Unanswered",
      summary: (c, t) => `${c}/${t} questions correct (${t} questions)`,
      ratePill: (c, t, r) => `🎯 ${c}/${t} questions (${r}%)`,
      scoreDisplay: (s) => `Score: <span class="score-highlight">${s} points</span> / 100 points`,
      achieved: (n) => `Passed ${n}x`,
      taken: (n) => `Taken ${n}x`,
      prefHeaderInfo: (name, t, c) => `${name} Spot Quizzes (${t} questions / ${c} completed)`,
      genreHeaderInfo: (name, t, c) => `${name} Quizzes (${t} questions / ${c} completed)`,
      empty: "No spots or quizzes found.",
      emptyDetail: "No spots found for this prefecture.",
      loadingDetail: "Loading spot details...",
      detailError: "Failed to load details.",
      retryLoad: "Retry",
      loadError: "Failed to load data",
      reload: "Reload",
    },
    zh: {
      nationalTitle: "全国进度概览",
      earnedSpotsLabel: "已获景点",
      correctQuizzesLabel: "已完成问答",
      overallProgressLabel: "总体进度（问答完成率）",
      prefListTitle: "各都道府县进度",
      prefCount: (n) => `${n}个都道府县`,
      spotPill: (e, t) => `景点 ${e}/${t}`,
      genreSectionTitle: "按分类（辅助显示）",
      genreCountBadge: (n) => `${n}项`,
      open: "展开",
      close: "关闭",
      pass: "合格",
      retry: "再挑战",
      unattempted: "未挑战",
      correct: "◯ 正确",
      wrong: "✕ 错误",
      unanswered: "未作答",
      summary: (c, t) => `答对${c}题 / 共${t}题`,
      ratePill: (c, t, r) => `🎯 ${c}/${t}题 (${r}%)`,
      scoreDisplay: (s) => `得分：<span class="score-highlight">${s}分</span> / 100分`,
      achieved: (n) => `达成${n}次`,
      taken: (n) => `答题${n}次`,
      prefHeaderInfo: (name, t, c) => `${name}的景点问答（共${t}题 / ${c}题达成）`,
      genreHeaderInfo: (name, t, c) => `${name}的问答（共${t}题 / ${c}题达成）`,
      empty: "暂无景点或问答数据。",
      emptyDetail: "该都道府县暂无景点数据。",
      loadingDetail: "正在加载景点详情…",
      detailError: "详情加载失败。",
      retryLoad: "重试",
      loadError: "数据加载失败",
      reload: "重新加载",
    },
    ko: {
      nationalTitle: "전국 진행 요약",
      earnedSpotsLabel: "획득 스팟",
      correctQuizzesLabel: "달성 퀴즈",
      overallProgressLabel: "전체 진행률 (퀴즈 달성률)",
      prefListTitle: "도도부현별 진행 상황",
      prefCount: (n) => `${n}개 도도부현`,
      spotPill: (e, t) => `스팟 ${e}/${t}`,
      genreSectionTitle: "카테고리별 (보조 표시)",
      genreCountBadge: (n) => `${n}개`,
      open: "펼치기",
      close: "접기",
      pass: "통과",
      retry: "재도전",
      unattempted: "미도전",
      correct: "◯ 정답",
      wrong: "✕ 오답",
      unanswered: "미답변",
      summary: (c, t) => `${t}문제 중 ${c}문제 정답 (총 ${t}문제)`,
      ratePill: (c, t, r) => `🎯 ${c}/${t}문제 (${r}%)`,
      scoreDisplay: (s) => `점수: <span class="score-highlight">${s}점</span> / 100점`,
      achieved: (n) => `${n}회 달성`,
      taken: (n) => `${n}회 응시`,
      prefHeaderInfo: (name, t, c) => `${name} 스팟 퀴즈 (총 ${t}문제 / ${c}문제 달성)`,
      genreHeaderInfo: (name, t, c) => `${name} 퀴즈 (총 ${t}문제 / ${c}문제 달성)`,
      empty: "등록된 관광지・퀴즈 데이터가 없습니다.",
      emptyDetail: "이 도도부현에 등록된 스팟이 없습니다.",
      loadingDetail: "스팟 상세 정보를 불러오는 중…",
      detailError: "상세 정보를 불러오지 못했습니다.",
      retryLoad: "다시 시도",
      loadError: "데이터를 불러오지 못했습니다",
      reload: "새로고침",
    },
  };
  return labels[lang] || labels.ja;
}

function clampProgressPercent(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function buildProgressApiUrl(mode, extraParams = {}) {
  const lang = getMypageLang();
  const params = new URLSearchParams({ mode, lang });
  const user = mypageProgressState.user;
  if (user?.id) params.set("user_id", String(user.id));
  if (user?.email) params.set("email", user.email);
  Object.entries(extraParams).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      params.set(key, String(val));
    }
  });
  return `/api/mypage_progress.php?${params.toString()}`;
}

function buildSpotCardsHtml(spots, t) {
  return spots.map((spot) => {
    const localizedSpotName = localizeMypageText(spot.spot_name);
    const localizedCity = spot.city ? localizeMypageText(spot.city) : "";
    const badgeText = spot.passed ? t.pass : (spot.answered_count > 0 ? t.retry : t.unattempted);
    const badgeStyle = spot.passed
      ? ""
      : (spot.answered_count > 0
          ? 'style="background:#fef3c7;color:#b45309;"'
          : 'style="background:#e2e8f0;color:#475569;"');

    const qBadgesHtml = (spot.quizzes || []).map((q) => {
      if (q.is_correct) {
        return `<span class="q-badge">Q${q.question_order} ${t.correct}</span>`;
      } else if (q.answered) {
        return `<span class="q-badge" style="background:#fee2e2;color:#dc2626;border-color:#fca5a5;">Q${q.question_order} ${t.wrong}</span>`;
      } else {
        return `<span class="q-badge" style="background:#f1f5f9;color:#64748b;border-color:#cbd5e1;">Q${q.question_order} ${t.unanswered}</span>`;
      }
    }).join("");

    return `
      <div class="spot-card">
        <div class="spot-card-top">
          <div class="spot-title-wrap">
            <div class="spot-title">${escapeHtml(localizedSpotName)}</div>
            ${localizedCity ? `<div class="spot-city">${escapeHtml(localizedCity)}</div>` : ""}
          </div>
          <span class="pass-badge" ${badgeStyle}>${badgeText}</span>
        </div>
        <div class="quiz-results-row">
          ${qBadgesHtml}
          <span class="q-summary">${t.summary(spot.correct_count, spot.total_count)}</span>
        </div>
        <div class="spot-card-footer">
          <span>${t.scoreDisplay(spot.score)}</span>
          <span>・</span>
          <span>${t.achieved(spot.achieved_count)}</span>
          <span>・</span>
          <span>${t.taken(spot.taken_count)}</span>
        </div>
      </div>
    `;
  }).join("");
}

function buildPrefectureDetailHtml(prefName, t) {
  if (mypageProgressState.detailInFlight.has(prefName)) {
    return `<div class="detail-loading-box">${escapeHtml(t.loadingDetail)}</div>`;
  }

  if (mypageProgressState.detailErrors.has(prefName)) {
    return `
      <div class="mypage-error-box">
        <span>${escapeHtml(t.detailError)}</span>
        <button type="button" class="toggle-btn" data-pref-retry="${escapeHtml(prefName)}">${escapeHtml(t.retryLoad)}</button>
      </div>
    `;
  }

  if (!mypageProgressState.detailCache.has(prefName)) {
    return `<div class="detail-loading-box">${escapeHtml(t.loadingDetail)}</div>`;
  }

  const detail = mypageProgressState.detailCache.get(prefName);
  const spots = Array.isArray(detail?.spots) ? detail.spots : [];
  if (spots.length === 0) {
    return `<div class="detail-loading-box">${escapeHtml(t.emptyDetail)}</div>`;
  }

  const localizedPrefName = localizeMypageText(prefName);
  return `
    <div class="details-header">
      <span>${t.prefHeaderInfo(escapeHtml(localizedPrefName), detail.total_quizzes ?? 0, detail.correct_quizzes ?? 0)}</span>
    </div>
    <div class="spot-grid">
      ${buildSpotCardsHtml(spots, t)}
    </div>
  `;
}

function renderMypageProgress() {
  const nationalCard = document.getElementById("nationalSummaryCard");
  const prefCard = document.getElementById("prefectureProgressCard");
  const genreCard = document.getElementById("genreSummaryCard");
  if (!nationalCard || !prefCard || !genreCard) return;

  const summary = mypageProgressState.summary;
  if (!summary) return;

  const lang = getMypageLang();
  const t = getMypageProgressLabels(lang);
  const national = summary.national || {};
  const prefectures = Array.isArray(summary.prefectures) ? summary.prefectures : [];
  const categories = Array.isArray(summary.categories) ? summary.categories : [];

  if (prefectures.length === 0 && (national.total_spots || 0) === 0) {
    nationalCard.innerHTML = `<div style="padding:20px;text-align:center;color:rgba(255,255,255,0.9);">${escapeHtml(t.empty)}</div>`;
    prefCard.style.display = "none";
    genreCard.style.display = "none";
    return;
  }

  const spotRate = clampProgressPercent(national.spot_rate);
  const quizRate = clampProgressPercent(national.quiz_rate);

  nationalCard.innerHTML = `
    <div class="national-summary-header">
      <h2 class="national-summary-title">${escapeHtml(t.nationalTitle)}</h2>
    </div>
    <div class="national-kpi-grid">
      <div class="national-kpi-box">
        <div class="national-kpi-label">${escapeHtml(t.earnedSpotsLabel)}</div>
        <div class="national-kpi-row">
          <span class="national-kpi-value">${Number(national.earned_spots || 0)} / ${Number(national.total_spots || 0)}</span>
          <span class="national-kpi-rate">${spotRate}%</span>
        </div>
      </div>
      <div class="national-kpi-box">
        <div class="national-kpi-label">${escapeHtml(t.correctQuizzesLabel)}</div>
        <div class="national-kpi-row">
          <span class="national-kpi-value">${Number(national.correct_quizzes || 0)} / ${Number(national.total_quizzes || 0)}</span>
          <span class="national-kpi-rate">${quizRate}%</span>
        </div>
      </div>
    </div>
    <div class="national-progress-wrap">
      <div class="national-progress-meta">
        <span>${escapeHtml(t.overallProgressLabel)}</span>
        <span>${quizRate}%</span>
      </div>
      <div class="national-progress-bar" role="progressbar" aria-valuenow="${quizRate}" aria-valuemin="0" aria-valuemax="100">
        <div class="national-progress-fill" style="width: ${quizRate}%;"></div>
      </div>
    </div>
  `;

  if (prefectures.length > 0) {
    const regionGroups = [];
    const regionGroupMap = new Map();

    prefectures.forEach((pref) => {
      const regionKey = String(pref.region || "その他");
      if (!regionGroupMap.has(regionKey)) {
        const group = { region: regionKey, items: [] };
        regionGroupMap.set(regionKey, group);
        regionGroups.push(group);
      }
      regionGroupMap.get(regionKey).items.push(pref);
    });

    const groupsHtml = regionGroups.map((group) => {
      const regionLabel = getRegionLabel(group.region, lang);
      const rowsHtml = group.items.map((pref) => {
        const prefName = String(pref.prefecture || "");
        const localizedPrefName = localizeMypageText(prefName);
        const isOpen = mypageProgressState.openPrefectures.has(prefName);
        const prefQuizRate = clampProgressPercent(pref.quiz_rate);

        return `
          <div class="pref-item ${isOpen ? "is-open" : ""}" data-prefecture="${escapeHtml(prefName)}">
            <button
              type="button"
              class="pref-row"
              data-pref-toggle="${escapeHtml(prefName)}"
              aria-expanded="${isOpen ? "true" : "false"}"
            >
              <div class="pref-row-top">
                <div class="pref-title-group">
                  <span class="pin-icon" aria-hidden="true">📍</span>
                  <span class="pref-name">${escapeHtml(localizedPrefName)}</span>
                </div>
                <span class="pref-toggle-pill">${escapeHtml(isOpen ? t.close : t.open)}</span>
              </div>
              <div class="pref-stats-row">
                <span class="pref-spot-pill">${escapeHtml(t.spotPill(pref.earned_spots ?? 0, pref.total_spots ?? 0))}</span>
                <span class="rate-pill">${t.ratePill(pref.correct_quizzes ?? 0, pref.total_quizzes ?? 0, prefQuizRate)}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${prefQuizRate}%;"></div>
              </div>
            </button>
            <div class="pref-details" style="${isOpen ? "" : "display: none;"}">
              ${isOpen ? buildPrefectureDetailHtml(prefName, t) : ""}
            </div>
          </div>
        `;
      }).join("");

      return `
        <div class="region-group">
          <div class="region-group-header">
            <span class="region-group-title">${escapeHtml(regionLabel)}</span>
            <span class="region-group-count">${escapeHtml(t.prefCount(group.items.length))}</span>
          </div>
          ${rowsHtml}
        </div>
      `;
    }).join("");

    prefCard.style.display = "";
    prefCard.innerHTML = `
      <div class="section-card-header">
        <h2 class="section-card-title">${escapeHtml(t.prefListTitle)}</h2>
      </div>
      ${groupsHtml}
    `;
  } else {
    prefCard.style.display = "none";
    prefCard.innerHTML = "";
  }

  if (categories.length > 0) {
    const isGenreOpen = mypageProgressState.genreSectionOpen;
    const genreRowsHtml = categories.map((cat) => {
      const catName = String(cat.category || "");
      const localizedCatName = localizeMypageText(catName);
      const catRate = clampProgressPercent(cat.rate);
      return `
        <div class="genre-item">
          <div class="genre-item-top">
            <span class="genre-item-title">${t.genreHeaderInfo(escapeHtml(localizedCatName), cat.total_quizzes ?? 0, cat.correct_quizzes ?? 0)}</span>
            <span class="rate-pill">${t.ratePill(cat.correct_quizzes ?? 0, cat.total_quizzes ?? 0, catRate)}</span>
          </div>
          <div class="genre-progress-track">
            <div class="genre-progress-fill" style="width: ${catRate}%;"></div>
          </div>
        </div>
      `;
    }).join("");

    genreCard.style.display = "";
    genreCard.innerHTML = `
      <button
        type="button"
        class="genre-section-toggle"
        id="genreSectionToggleBtn"
        aria-expanded="${isGenreOpen ? "true" : "false"}"
      >
        <span class="genre-toggle-left">
          <span class="section-card-title">${escapeHtml(t.genreSectionTitle)}</span>
          <span class="genre-count-badge">${escapeHtml(t.genreCountBadge(categories.length))}</span>
        </span>
        <span class="pref-toggle-pill">${escapeHtml(isGenreOpen ? t.close : t.open)}</span>
      </button>
      <div class="genre-section-body" style="${isGenreOpen ? "" : "display: none;"}">
        ${genreRowsHtml}
      </div>
    `;
  } else {
    genreCard.style.display = "none";
    genreCard.innerHTML = "";
  }
}

async function fetchPrefectureDetail(prefName) {
  if (!prefName || mypageProgressState.detailInFlight.has(prefName)) return;

  mypageProgressState.detailInFlight.add(prefName);
  mypageProgressState.detailErrors.delete(prefName);
  renderMypageProgress();

  try {
    const url = buildProgressApiUrl("detail", { prefecture: prefName });
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "ok" || !Array.isArray(data.spots)) {
      throw new Error("Invalid detail response");
    }
    mypageProgressState.detailCache.set(prefName, data);
  } catch (err) {
    console.error("都道府県詳細の取得エラー:", prefName, err);
    mypageProgressState.detailErrors.set(prefName, true);
  } finally {
    mypageProgressState.detailInFlight.delete(prefName);
    renderMypageProgress();
  }
}

async function togglePrefectureRow(prefName) {
  if (!prefName) return;
  if (mypageProgressState.openPrefectures.has(prefName)) {
    mypageProgressState.openPrefectures.delete(prefName);
    renderMypageProgress();
    return;
  }

  mypageProgressState.openPrefectures.add(prefName);
  renderMypageProgress();

  if (!mypageProgressState.detailCache.has(prefName)) {
    await fetchPrefectureDetail(prefName);
  }
}

function initMypageProgressHandlers() {
  if (mypageProgressState.handlersInitialized) return;
  mypageProgressState.handlersInitialized = true;

  const prefCard = document.getElementById("prefectureProgressCard");
  if (prefCard) {
    prefCard.addEventListener("click", (event) => {
      const retryBtn = event.target.closest("[data-pref-retry]");
      if (retryBtn) {
        const prefName = retryBtn.getAttribute("data-pref-retry") || "";
        fetchPrefectureDetail(prefName);
        return;
      }

      const toggleBtn = event.target.closest("[data-pref-toggle]");
      if (toggleBtn) {
        const prefName = toggleBtn.getAttribute("data-pref-toggle") || "";
        togglePrefectureRow(prefName);
      }
    });
  }

  const genreCard = document.getElementById("genreSummaryCard");
  if (genreCard) {
    genreCard.addEventListener("click", (event) => {
      const toggleBtn = event.target.closest("#genreSectionToggleBtn");
      if (!toggleBtn) return;
      mypageProgressState.genreSectionOpen = !mypageProgressState.genreSectionOpen;
      renderMypageProgress();
    });
  }
}

async function loadMypageSummary(currentUser = null) {
  const nationalCard = document.getElementById("nationalSummaryCard");
  const prefCard = document.getElementById("prefectureProgressCard");
  const genreCard = document.getElementById("genreSummaryCard");
  if (!nationalCard) return;

  initMypageProgressHandlers();
  mypageProgressState.user = currentUser || null;
  mypageProgressState.summary = null;
  mypageProgressState.openPrefectures.clear();
  mypageProgressState.detailCache.clear();
  mypageProgressState.detailInFlight.clear();
  mypageProgressState.detailErrors.clear();

  const t = getMypageProgressLabels(getMypageLang());

  try {
    const res = await fetch(buildProgressApiUrl("summary"), {
      credentials: "include",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "ok") {
      throw new Error("Invalid summary response");
    }

    mypageProgressState.summary = data;
    renderMypageProgress();
  } catch (err) {
    console.error("マイページ達成状況の取得エラー:", err);
    if (prefCard) prefCard.style.display = "none";
    if (genreCard) genreCard.style.display = "none";
    nationalCard.innerHTML = `<div class="mypage-error-box"><span>${escapeHtml(t.loadError)}</span><button type="button" class="toggle-btn" onclick="window.location.reload()">${escapeHtml(t.reload)}</button></div>`;
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function initProfileNameEditor(currentUser) {
  const editBtn = document.getElementById("editNameBtn");
  const form = document.getElementById("editNameForm");
  const input = document.getElementById("editNameInput");
  const saveBtn = document.getElementById("saveNameBtn");
  const cancelBtn = document.getElementById("cancelNameBtn");
  const feedbackEl = document.getElementById("editNameFeedback");
  const nameEl = document.getElementById("userName");
  if (!editBtn || !form || !input || !saveBtn || !cancelBtn || !feedbackEl || !nameEl) return;

  let hideFeedbackTimer = null;
  const showFeedback = (msg, isError) => {
    if (hideFeedbackTimer) {
      clearTimeout(hideFeedbackTimer);
      hideFeedbackTimer = null;
    }
    feedbackEl.textContent = msg;
    feedbackEl.classList.remove("is-success", "is-error");
    feedbackEl.classList.add(isError ? "is-error" : "is-success");
    feedbackEl.style.display = "block";
    if (!isError) {
      hideFeedbackTimer = setTimeout(() => {
        feedbackEl.style.display = "none";
      }, 3000);
    }
  };

  const hideFeedback = () => {
    if (hideFeedbackTimer) {
      clearTimeout(hideFeedbackTimer);
      hideFeedbackTimer = null;
    }
    feedbackEl.style.display = "none";
  };

  editBtn.addEventListener("click", () => {
    input.value = (nameEl.textContent || (currentUser && currentUser.name) || "").trim();
    hideFeedback();
    form.style.display = "flex";
    input.focus();
  });

  cancelBtn.addEventListener("click", () => {
    form.style.display = "none";
    hideFeedback();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const l = getProfileEditLabels(getMypageLang());
    const rawValue = input.value;

    if (/[\x00-\x1F\x7F]/.test(rawValue)) {
      showFeedback(l.invalidErr, true);
      return;
    }

    const trimmed = rawValue.replace(/^[\s\u3000]+|[\s\u3000]+$/g, "");
    if (!trimmed) {
      showFeedback(l.emptyErr, true);
      return;
    }

    if (Array.from(trimmed).length > 50) {
      showFeedback(l.tooLongErr, true);
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = l.savingBtn;
    hideFeedback();

    try {
      const res = await fetch("/api/update_profile.php", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: rawValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status !== "ok") {
        const msg = res.status === 400 && typeof data.message === "string" && data.message.includes("50")
          ? l.tooLongErr
          : l.failErr;
        showFeedback(msg, true);
        return;
      }

      nameEl.textContent = data.name;
      if (currentUser) currentUser.name = data.name;
      form.style.display = "none";
      showFeedback(l.updated, false);
    } catch (err) {
      console.error("表示名更新エラー:", err);
      showFeedback(l.failErr, true);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = getProfileEditLabels(getMypageLang()).saveBtn;
    }
  });
}

function initDeleteAccountUI() {
  const deleteBtn = document.getElementById("deleteAccountBtn");
  const confirmBox = document.getElementById("deleteAccountConfirmBox");
  const confirmBtn = document.getElementById("confirmDeleteAccountBtn");
  const cancelBtn = document.getElementById("cancelDeleteAccountBtn");
  const errorEl = document.getElementById("deleteAccountErrorMsg");
  if (!deleteBtn || !confirmBox || !confirmBtn || !cancelBtn || !errorEl) return;

  deleteBtn.addEventListener("click", () => {
    errorEl.style.display = "none";
    confirmBox.style.display = "flex";
    confirmBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  cancelBtn.addEventListener("click", () => {
    errorEl.style.display = "none";
    confirmBox.style.display = "none";
  });

  confirmBtn.addEventListener("click", async () => {
    const l = getDeleteAccountLabels(getMypageLang());
    confirmBtn.disabled = true;
    confirmBtn.textContent = l.deletingBtn;
    errorEl.style.display = "none";

    try {
      const res = await fetch("/api/delete_account.php", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status !== "ok") {
        errorEl.textContent = data.message || l.failErr;
        errorEl.style.display = "block";
        return;
      }

      localStorage.removeItem("collectedStamps");
      localStorage.removeItem("linkedGoogleAccount");
      sessionStorage.clear();
      window.location.href = "/index.html";
    } catch (err) {
      console.error("アカウント削除エラー:", err);
      errorEl.textContent = l.failErr;
      errorEl.style.display = "block";
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = getDeleteAccountLabels(getMypageLang()).confirmBtn;
    }
  });
}

async function initSpotAdminLink() {
  const linkEl = document.getElementById("spotAdminLink");
  if (!linkEl) return;

  try {
    const res = await fetch("api/admin/check.php", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) return;

    const data = await res.json().catch(() => null);
    if (data && data.is_spot_admin === true) {
      linkEl.style.display = "inline-flex";
    }
  } catch (_) {
    // 非表示のまま維持し、既存のマイページ動作に影響させない
  }
}

function resolveMypageAvatarImageUrl(imagePath = "") {
  if (typeof imagePath === "string" && imagePath.trim() !== "") {
    return imagePath.trim().replace(/^\/+/, "");
  }
  return DEFAULT_MYPAGE_AVATAR_IMAGE;
}

function formatAvatarUnlockCondition(avatar) {
  const type = String(avatar?.unlock_type || "");
  const val = Number(avatar?.unlock_value || 0);
  if (type === "level") {
    return `Lv${val}で解放`;
  }
  if (type === "badge_count") {
    return `バッジ${val}個で解放`;
  }
  if (type === "gacha") {
    return "ガチャで入手";
  }
  return "";
}

function showAvatarFeedback(message, isError) {
  const feedbackEl = document.getElementById("avatarFeedback");
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.remove("is-success", "is-error");
  feedbackEl.classList.add(isError ? "is-error" : "is-success");
  feedbackEl.style.display = "block";
}

function hideAvatarFeedback() {
  const feedbackEl = document.getElementById("avatarFeedback");
  if (!feedbackEl) return;
  feedbackEl.style.display = "none";
  feedbackEl.textContent = "";
}

async function loadProfileProgress(currentUser = null) {
  const blockEl = document.getElementById("profileProgressBlock");
  const avatarImgEl = document.getElementById("gameAvatarImg");
  const levelEl = document.getElementById("progressLevel");
  const coinsEl = document.getElementById("progressCoins");
  const barWrapEl = document.getElementById("progressXpBarWrap");
  const barEl = document.getElementById("progressXpBar");
  const xpTextEl = document.getElementById("progressXpText");
  if (!blockEl) return;

  if (!currentUser) {
    blockEl.style.display = "none";
    return;
  }

  try {
    const res = await fetch("api/profile_summary.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !data.logged_in) {
      blockEl.style.display = "none";
      const gachaSectionEl = document.getElementById("gachaSection");
      if (gachaSectionEl) gachaSectionEl.style.display = "none";
      return;
    }

    const level = Math.max(1, Number(data.level || 1));
    const xpTotal = Math.max(0, Number(data.xp_total || 0));
    const levelXpBase = Math.max(0, Number(data.level_xp_base || 0));
    const nextLevelXp = data.next_level_xp === null || data.next_level_xp === undefined
      ? null
      : Number(data.next_level_xp);
    const xpToNext = data.xp_to_next === null || data.xp_to_next === undefined
      ? null
      : Math.max(0, Number(data.xp_to_next));
    const coins = Number(data.coin_balance || 0);
    syncGachaCoinBalance(coins);

    let percent = 100;
    if (nextLevelXp !== null && nextLevelXp > levelXpBase) {
      percent = Math.max(0, Math.min(100, ((xpTotal - levelXpBase) / (nextLevelXp - levelXpBase)) * 100));
    }

    if (avatarImgEl) {
      avatarImgEl.src = resolveMypageAvatarImageUrl(data?.avatar?.image_path || "");
      avatarImgEl.alt = data?.avatar?.name ? String(data.avatar.name) : "現在のアバター";
    }
    if (levelEl) levelEl.textContent = `Lv ${level}`;
    if (coinsEl) coinsEl.textContent = `観コレコイン：${coins.toLocaleString("ja-JP")}`;
    if (barEl) barEl.style.width = `${percent.toFixed(1)}%`;
    if (barWrapEl) barWrapEl.setAttribute("aria-valuenow", String(Math.round(percent)));
    if (xpTextEl) {
      xpTextEl.textContent = nextLevelXp === null
        ? `${xpTotal.toLocaleString("ja-JP")} XP（最大レベル到達）`
        : `${xpTotal.toLocaleString("ja-JP")} XP（次のレベルまであと ${(xpToNext ?? 0).toLocaleString("ja-JP")} XP）`;
    }

    blockEl.style.display = "flex";
  } catch (err) {
    console.warn("プロフィール進捗サマリー取得スキップ:", err);
    blockEl.style.display = "none";
  }
}

function renderAvatarSection() {
  const previewImgEl = document.getElementById("avatarPreviewImg");
  const previewNameEl = document.getElementById("avatarPreviewName");
  const applyBtn = document.getElementById("avatarApplyBtn");
  const gridEl = document.getElementById("avatarGrid");
  if (!gridEl) return;

  const avatars = mypageAvatarState.avatars || [];
  const previewAvatar =
    avatars.find((a) => a.code === mypageAvatarState.previewCode) ||
    avatars.find((a) => a.code === mypageAvatarState.appliedCode) ||
    avatars[0] ||
    null;

  if (previewAvatar) {
    if (previewImgEl) {
      previewImgEl.src = resolveMypageAvatarImageUrl(previewAvatar.image_path);
      previewImgEl.alt = previewAvatar.name || "";
    }
    if (previewNameEl) {
      previewNameEl.textContent = previewAvatar.name || "";
    }
  }

  if (applyBtn) {
    const canApply = Boolean(
      !mypageAvatarState.saving &&
      previewAvatar &&
      previewAvatar.unlocked &&
      previewAvatar.code !== mypageAvatarState.appliedCode
    );
    applyBtn.disabled = !canApply;
    applyBtn.textContent = mypageAvatarState.saving ? "保存中…" : "決定";
  }

  gridEl.innerHTML = avatars.map((avatar) => {
    const imgUrl = resolveMypageAvatarImageUrl(avatar.image_path);
    const isUnlocked = Boolean(avatar.unlocked);
    const isApplied = avatar.code === mypageAvatarState.appliedCode;
    const isPreview = avatar.code === mypageAvatarState.previewCode;

    if (isUnlocked) {
      return `
        <button
          type="button"
          class="avatar-card is-unlocked ${isPreview ? "is-selected" : ""}"
          data-avatar-code="${escapeHtml(avatar.code)}"
          aria-pressed="${isPreview ? "true" : "false"}"
        >
          ${isApplied ? '<span class="avatar-equipped-badge">着用中</span>' : ""}
          <div class="avatar-card-thumb">
            <img class="avatar-card-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(avatar.name)}" />
          </div>
          <span class="avatar-card-name">${escapeHtml(avatar.name)}</span>
        </button>
      `;
    }

    const condText = formatAvatarUnlockCondition(avatar);
    return `
      <div class="avatar-card is-locked" aria-disabled="true">
        <div class="avatar-card-thumb">
          <img class="avatar-card-img is-locked-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(avatar.name)}" />
        </div>
        <span class="avatar-card-name">${escapeHtml(avatar.name)}</span>
        ${condText ? `<span class="avatar-unlock-cond">${escapeHtml(condText)}</span>` : ""}
      </div>
    `;
  }).join("");
}

function initAvatarSectionHandlers() {
  if (mypageAvatarState.handlersInitialized) return;
  mypageAvatarState.handlersInitialized = true;

  const gridEl = document.getElementById("avatarGrid");
  const applyBtn = document.getElementById("avatarApplyBtn");

  if (gridEl) {
    gridEl.addEventListener("click", (event) => {
      const cardBtn = event.target.closest("button[data-avatar-code]");
      if (!cardBtn || mypageAvatarState.saving) return;
      const code = cardBtn.getAttribute("data-avatar-code") || "";
      const target = mypageAvatarState.avatars.find((a) => a.code === code && a.unlocked);
      if (!target) return;

      mypageAvatarState.previewCode = target.code;
      hideAvatarFeedback();
      renderAvatarSection();
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener("click", async () => {
      if (mypageAvatarState.saving) return;
      const code = mypageAvatarState.previewCode;
      if (!code || code === mypageAvatarState.appliedCode) return;

      mypageAvatarState.saving = true;
      hideAvatarFeedback();
      renderAvatarSection();

      try {
        const res = await fetch("api/avatar/select.php", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "success" || !data.avatar) {
          showAvatarFeedback(data.message || "衣装の変更に失敗しました", true);
          return;
        }

        const updatedCode = String(data.avatar.code || code);
        mypageAvatarState.appliedCode = updatedCode;
        mypageAvatarState.previewCode = updatedCode;
        mypageAvatarState.avatars = mypageAvatarState.avatars.map((a) => ({
          ...a,
          selected: a.code === updatedCode,
        }));

        const gameAvatarImgEl = document.getElementById("gameAvatarImg");
        if (gameAvatarImgEl) {
          gameAvatarImgEl.src = resolveMypageAvatarImageUrl(data.avatar.image_path);
          gameAvatarImgEl.alt = data.avatar.name || "現在のアバター";
        }

        showAvatarFeedback(`「${data.avatar.name || ""}」に着替えました`, false);
      } catch (err) {
        console.error("アバター変更エラー:", err);
        showAvatarFeedback("通信エラーにより衣装を変更できませんでした", true);
      } finally {
        mypageAvatarState.saving = false;
        renderAvatarSection();
      }
    });
  }
}

async function loadAvatarList(currentUser = null) {
  const sectionEl = document.getElementById("avatarSection");
  if (!sectionEl) return;

  if (!currentUser) {
    sectionEl.style.display = "none";
    return;
  }

  try {
    const res = await fetch("api/avatar/list.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !data.logged_in || !Array.isArray(data.avatars)) {
      sectionEl.style.display = "none";
      return;
    }

    mypageAvatarState.avatars = data.avatars;
    const selected = data.avatars.find((a) => a.selected) || data.avatars.find((a) => a.code === "base_default") || data.avatars[0];
    mypageAvatarState.appliedCode = selected ? selected.code : "base_default";
    mypageAvatarState.previewCode = mypageAvatarState.appliedCode;

    sectionEl.style.display = "flex";
    initAvatarSectionHandlers();
    renderAvatarSection();
  } catch (err) {
    console.warn("アバター一覧取得スキップ:", err);
    sectionEl.style.display = "none";
  }
}

function formatMypageItemRemainingMinutes(remainingSec) {
  return Math.max(1, Math.ceil(Math.max(0, Number(remainingSec || 0)) / 60));
}

function showItemFeedback(message, isError) {
  const feedbackEl = document.getElementById("itemFeedback");
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.remove("is-success", "is-error");
  feedbackEl.classList.add(isError ? "is-error" : "is-success");
  feedbackEl.style.display = "block";
}

function hideItemFeedback() {
  const feedbackEl = document.getElementById("itemFeedback");
  if (!feedbackEl) return;
  feedbackEl.style.display = "none";
  feedbackEl.textContent = "";
}

function getMatchedItemEffects(item) {
  const effects = Array.isArray(mypageItemState.activeEffects) ? mypageItemState.activeEffects : [];
  if (!item) return [];
  return effects.filter((ef) => {
    if (!ef || ef.item_code !== item.code) return false;
    if (Number(ef.remaining_sec || 0) <= 0) return false;
    if (item.code === "xp_boost") {
      return ef.spot_id === null || ef.spot_id === undefined;
    }
    return true;
  });
}

function renderItemSection() {
  const listEl = document.getElementById("itemList");
  const exchangeEl = document.getElementById("exchangeArea");
  if (!listEl || !exchangeEl) return;

  const items = Array.isArray(mypageItemState.items) ? mypageItemState.items : [];

  listEl.innerHTML = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity || 0));
    const matchedEffects = getMatchedItemEffects(item);
    const isEffectActive = matchedEffects.length > 0;
    const maxRemainingSec = isEffectActive
      ? Math.max(...matchedEffects.map((ef) => Number(ef.remaining_sec || 0)))
      : 0;
    const activeBadgeHtml = isEffectActive
      ? `<span class="item-active-badge">効果中（残り約${formatMypageItemRemainingMinutes(maxRemainingSec)}分）</span>`
      : "";

    let actionBtnHtml = "";
    if (item.code === "xp_boost") {
      const btnDisabled = mypageItemState.busy || qty <= 0 || isEffectActive;
      const btnLabel = isEffectActive ? "効果中" : "使う";
      actionBtnHtml = `<button type="button" class="item-use-btn" data-use-item="xp_boost" ${btnDisabled ? "disabled" : ""}>${escapeHtml(btnLabel)}</button>`;
    }

    return `
      <div class="item-row">
        <div class="item-row-info">
          <div class="item-row-header">
            <span class="item-name">${escapeHtml(item.name || item.code)}</span>
            ${activeBadgeHtml}
          </div>
          <div class="item-desc">${escapeHtml(item.description || "")}</div>
        </div>
        <div class="item-row-right">
          <span class="item-qty">×${qty}</span>
          ${actionBtnHtml}
        </div>
      </div>
    `;
  }).join("");

  const exchangeableItems = items.filter((item) => item.coin_price !== null && item.coin_price !== undefined);
  exchangeEl.innerHTML = exchangeableItems.map((item) => {
    const price = Math.max(0, Number(item.coin_price || 0));
    const qty = Math.max(0, Number(item.quantity || 0));
    const maxHold = Math.max(0, Number(item.max_hold || 0));
    const isAtLimit = maxHold > 0 && qty >= maxHold;
    const isAffordable = mypageItemState.coinBalance >= price;
    const btnDisabled = mypageItemState.busy || !isAffordable || isAtLimit;

    return `
      <div class="exchange-card">
        <div class="exchange-info">
          <div class="item-name">${escapeHtml(item.name || item.code)}</div>
          <div class="exchange-meta">
            <span class="exchange-price">${price.toLocaleString("ja-JP")} コイン</span>
            <span>所持：×${qty}${maxHold > 0 ? ` / ${maxHold}` : ""}</span>
          </div>
        </div>
        <button
          type="button"
          class="item-exchange-btn"
          data-exchange-item="${escapeHtml(item.code)}"
          ${btnDisabled ? "disabled" : ""}
        >交換する</button>
      </div>
    `;
  }).join("");
}

function initItemSectionHandlers() {
  if (mypageItemState.handlersInitialized) return;
  mypageItemState.handlersInitialized = true;

  const listEl = document.getElementById("itemList");
  const exchangeEl = document.getElementById("exchangeArea");

  if (listEl) {
    listEl.addEventListener("click", async (event) => {
      const useBtn = event.target.closest('button[data-use-item="xp_boost"]');
      if (!useBtn || useBtn.disabled || mypageItemState.busy) return;

      const ok = confirm("XPブーストを使います。30分間、獲得XPが1.5倍になります。よろしいですか？");
      if (!ok) return;

      mypageItemState.busy = true;
      hideItemFeedback();
      renderItemSection();

      try {
        const res = await fetch("api/items/use.php", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_code: "xp_boost" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "success") {
          showItemFeedback(data.message || "アイテムの使用に失敗しました", true);
          return;
        }

        await Promise.all([
          loadItemSection(mypageItemState.user),
          loadProfileProgress(mypageItemState.user),
        ]);
        showItemFeedback("XPブーストを使用しました（30分間、獲得XPが1.5倍になります）", false);
      } catch (err) {
        console.error("XPブースト使用エラー:", err);
        showItemFeedback("通信エラーによりアイテムを使用できませんでした", true);
      } finally {
        mypageItemState.busy = false;
        renderItemSection();
      }
    });
  }

  if (exchangeEl) {
    exchangeEl.addEventListener("click", async (event) => {
      const exBtn = event.target.closest("button[data-exchange-item]");
      if (!exBtn || exBtn.disabled || mypageItemState.busy) return;

      const code = exBtn.getAttribute("data-exchange-item") || "";
      if (!code) return;
      const targetItem = mypageItemState.items.find((it) => it.code === code);
      const targetName = targetItem?.name || code;

      mypageItemState.busy = true;
      hideItemFeedback();
      renderItemSection();

      try {
        const res = await fetch("api/items/exchange.php", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_code: code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "success") {
          showItemFeedback(data.message || "アイテムの交換に失敗しました", true);
          return;
        }

        await Promise.all([
          loadItemSection(mypageItemState.user),
          loadProfileProgress(mypageItemState.user),
        ]);
        showItemFeedback(`「${targetName}」を交換しました`, false);
      } catch (err) {
        console.error("アイテム交換エラー:", err);
        showItemFeedback("通信エラーによりアイテムを交換できませんでした", true);
      } finally {
        mypageItemState.busy = false;
        renderItemSection();
      }
    });
  }
}

async function loadItemSection(currentUser = null) {
  const sectionEl = document.getElementById("itemSection");
  if (!sectionEl) return;

  mypageItemState.user = currentUser || null;
  if (!currentUser) {
    sectionEl.style.display = "none";
    return;
  }

  try {
    const res = await fetch("api/items/list.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !data.logged_in || !Array.isArray(data.items)) {
      sectionEl.style.display = "none";
      return;
    }

    mypageItemState.coinBalance = Math.max(0, Number(data.coin_balance || 0));
    mypageItemState.items = data.items;
    mypageItemState.activeEffects = Array.isArray(data.active_effects) ? data.active_effects : [];

    syncGachaCoinBalance(mypageItemState.coinBalance);

    sectionEl.style.display = "flex";
    initItemSectionHandlers();
    renderItemSection();
  } catch (err) {
    console.warn("アイテム一覧取得スキップ:", err);
    sectionEl.style.display = "none";
  }
}

function showGachaFeedback(message, isError) {
  const feedbackEl = document.getElementById("gachaFeedback");
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.remove("is-success", "is-error");
  feedbackEl.classList.add(isError ? "is-error" : "is-success");
  feedbackEl.style.display = "block";
}

function hideGachaFeedback() {
  const feedbackEl = document.getElementById("gachaFeedback");
  if (!feedbackEl) return;
  feedbackEl.style.display = "none";
  feedbackEl.textContent = "";
}

function renderGachaSection() {
  const balanceEl = document.getElementById("gachaCoinBalance");
  const drawBtn = document.getElementById("gachaDrawBtn");
  const balance = Math.max(0, Number(mypageGachaState.coinBalance || 0));

  if (balanceEl) {
    balanceEl.textContent = `${balance.toLocaleString("ja-JP")} コイン`;
  }
  if (drawBtn) {
    drawBtn.disabled = mypageGachaState.drawing || balance < GACHA_COST_COIN;
    drawBtn.textContent = mypageGachaState.drawing
      ? "抽選中…"
      : `ガチャを引く（${GACHA_COST_COIN}コイン）`;
  }
}

function syncGachaCoinBalance(coinBalance) {
  mypageGachaState.coinBalance = Math.max(0, Number(coinBalance || 0));
  renderGachaSection();
}

function openGachaResultModal(result) {
  const modalEl = document.getElementById("gachaResultModal");
  const bodyEl = document.getElementById("gachaResultBody");
  if (!modalEl || !bodyEl || !result) return;

  const isAvatar = result.type === "avatar";
  const nameHtml = `<div class="gacha-result-name">${escapeHtml(result.name || result.code || "")}</div>`;
  const convertedCoin = Math.max(0, Number(result.converted_coin || 0));

  let mediaHtml = "";
  let qtyHtml = "";
  let noteHtml = "";

  if (isAvatar) {
    const imgUrl = resolveMypageAvatarImageUrl(result.image_path || "");
    mediaHtml = `
      <div class="gacha-result-thumb">
        <img class="gacha-result-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(result.name || "")}" />
      </div>
    `;
    if (result.duplicate === true) {
      noteHtml = `<p class="gacha-result-note">既に持っている衣装のため、${convertedCoin || 50}コインに変換されました</p>`;
    }
  } else {
    const qty = Math.max(1, Number(result.quantity || 1));
    qtyHtml = `<div class="gacha-result-qty">×${qty}</div>`;
    if (convertedCoin > 0) {
      noteHtml = `<p class="gacha-result-note">所持上限のため、${convertedCoin}コインに変換されました</p>`;
    }
  }

  bodyEl.innerHTML = `${mediaHtml}${nameHtml}${qtyHtml}${noteHtml}`;
  modalEl.style.display = "flex";
}

function closeGachaResultModal() {
  const modalEl = document.getElementById("gachaResultModal");
  if (modalEl) modalEl.style.display = "none";
}

function renderGachaRatesTable(data) {
  const bodyEl = document.getElementById("gachaRatesBody");
  if (!bodyEl) return;

  const rates = Array.isArray(data?.rates) ? data.rates : [];
  const costCoin = Math.max(0, Number(data?.cost_coin ?? GACHA_COST_COIN));
  const rowsHtml = rates.map((row) => `
    <tr>
      <td>${escapeHtml(row.name || row.code || "")}</td>
      <td class="gacha-rates-num">×${Math.max(1, Number(row.quantity || 1))}</td>
      <td class="gacha-rates-num">${Number(row.rate_percent || 0)}%</td>
    </tr>
  `).join("");

  bodyEl.innerHTML = `
    <p class="gacha-rates-cost">1回 ${costCoin.toLocaleString("ja-JP")}コイン</p>
    <table class="gacha-rates-table">
      <thead>
        <tr>
          <th>対象</th>
          <th class="gacha-rates-num">個数</th>
          <th class="gacha-rates-num">率</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;
}

async function openGachaRatesModal() {
  const modalEl = document.getElementById("gachaRatesModal");
  const bodyEl = document.getElementById("gachaRatesBody");
  if (!modalEl || !bodyEl) return;

  modalEl.style.display = "flex";

  if (mypageGachaState.ratesCache) {
    renderGachaRatesTable(mypageGachaState.ratesCache);
    return;
  }

  bodyEl.innerHTML = `<div class="gacha-rates-loading">読み込み中…</div>`;

  try {
    const res = await fetch("api/gacha/rates.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !Array.isArray(data.rates)) {
      throw new Error("Invalid rates response");
    }
    mypageGachaState.ratesCache = data;
    renderGachaRatesTable(data);
  } catch (err) {
    console.error("提供割合の取得エラー:", err);
    bodyEl.innerHTML = `<div class="gacha-rates-error">提供割合の取得に失敗しました</div>`;
  }
}

function closeGachaRatesModal() {
  const modalEl = document.getElementById("gachaRatesModal");
  if (modalEl) modalEl.style.display = "none";
}

function initGachaSectionHandlers() {
  if (mypageGachaState.handlersInitialized) return;
  mypageGachaState.handlersInitialized = true;

  const drawBtn = document.getElementById("gachaDrawBtn");
  const ratesBtn = document.getElementById("gachaRatesBtn");
  const resultModal = document.getElementById("gachaResultModal");
  const resultCloseBtn = document.getElementById("gachaResultCloseBtn");
  const ratesModal = document.getElementById("gachaRatesModal");
  const ratesCloseBtn = document.getElementById("gachaRatesCloseBtn");

  if (drawBtn) {
    drawBtn.addEventListener("click", async () => {
      if (mypageGachaState.drawing || mypageGachaState.coinBalance < GACHA_COST_COIN) return;

      mypageGachaState.drawing = true;
      hideGachaFeedback();
      renderGachaSection();

      try {
        const res = await fetch("api/gacha/draw.php", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "success" || !data.result) {
          showGachaFeedback(data.message || "ガチャの実行に失敗しました", true);
          return;
        }

        syncGachaCoinBalance(data.coin_balance ?? 0);

        const refreshTasks = [
          loadProfileProgress(mypageGachaState.user),
          loadItemSection(mypageGachaState.user),
        ];
        if (data.result.type === "avatar" && !data.result.duplicate) {
          refreshTasks.push(loadAvatarList(mypageGachaState.user));
        }
        await Promise.all(refreshTasks);

        openGachaResultModal(data.result);
      } catch (err) {
        console.error("ガチャ実行エラー:", err);
        showGachaFeedback("通信エラーによりガチャを実行できませんでした", true);
      } finally {
        mypageGachaState.drawing = false;
        renderGachaSection();
      }
    });
  }

  if (ratesBtn) {
    ratesBtn.addEventListener("click", () => {
      openGachaRatesModal();
    });
  }

  if (resultCloseBtn) {
    resultCloseBtn.addEventListener("click", closeGachaResultModal);
  }
  if (resultModal) {
    resultModal.addEventListener("click", (event) => {
      if (event.target === resultModal) {
        closeGachaResultModal();
      }
    });
  }

  if (ratesCloseBtn) {
    ratesCloseBtn.addEventListener("click", closeGachaRatesModal);
  }
  if (ratesModal) {
    ratesModal.addEventListener("click", (event) => {
      if (event.target === ratesModal) {
        closeGachaRatesModal();
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeGachaResultModal();
    closeGachaRatesModal();
  });
}

function initGachaSection(currentUser = null) {
  const sectionEl = document.getElementById("gachaSection");
  if (!sectionEl) return;

  mypageGachaState.user = currentUser || null;
  if (!currentUser) {
    sectionEl.style.display = "none";
    return;
  }

  sectionEl.style.display = "flex";
  initGachaSectionHandlers();
  renderGachaSection();
}

window.addEventListener("DOMContentLoaded", async () => {
  const user = await updateCurrentUserUI();
  applyProfileEditLanguage();
  applyDeleteAccountLanguage();
  initProfileNameEditor(user);
  initDeleteAccountUI();
  initSpotAdminLink();
  initGachaSection(user);
  loadProfileProgress(user);
  loadAvatarList(user);
  loadItemSection(user);
  await loadMypageSummary(user);

  document.addEventListener("change", (event) => {
    if (event.target && event.target.matches("[data-language]")) {
      setTimeout(() => {
        applyProfileEditLanguage();
        applyDeleteAccountLanguage();
        renderMypageProgress();
      }, 0);
    }
  });

  window.addEventListener("languageChanged", () => {
    applyProfileEditLanguage();
    applyDeleteAccountLanguage();
    renderMypageProgress();
  });

  const switchBtn = document.getElementById("switchGoogleAccountBtn");
  if (switchBtn) {
    switchBtn.addEventListener("click", () => {
      window.location.href = "/api/auth/google/login.php?from=mypage&src=script.js";
    });
  }

  const logoutBtn = document.getElementById("logoutGoogleBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutAccount);
  }
});