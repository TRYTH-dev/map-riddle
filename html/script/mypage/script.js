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

async function updateCurrentUserUI() {
  const nameEl = document.getElementById("userName");
  const emailEl = document.getElementById("userEmail");
  const badgeEl = document.getElementById("linkStatusBadge");
  const logoutBtn = document.getElementById("logoutGoogleBtn");
  const avatarImg = document.getElementById("userAvatarImg");
  const defaultSvg = document.getElementById("defaultAvatarSvg");

  try {
    const res = await fetch("/api/retarn.php", {
      credentials: "include",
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

async function loadMypageAreas(currentUser = null) {
  const container = document.getElementById("areaListCard");
  if (!container) return;

  const lang = getMypageLang();

  const labels = {
    ja: {
      areaPrefix: (n) => `第${n}エリア`,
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
      headerInfo: (name, t, c) => `${name} 観光スポットクイズ（全${t}問構成 / ${c}問達成）`,
      empty: "スポット・クイズデータが登録されていません。",
    },
    en: {
      areaPrefix: (n) => `Area ${n}`,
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
      scoreDisplay: (s) => `Score: <span class="score-highlight">${s}</span> / 100`,
      achieved: (n) => `Passed ${n}x`,
      taken: (n) => `Taken ${n}x`,
      headerInfo: (name, t, c) => `${name} Spot Quiz (${t} questions / ${c} completed)`,
      empty: "No spots or quizzes found.",
    },
    zh: {
      areaPrefix: (n) => `第${n}区域`,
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
      headerInfo: (name, t, c) => `${name} 观光景点问答（共${t}题 / 已完成${c}题）`,
      empty: "暂无景点或问答数据。",
    },
    ko: {
      areaPrefix: (n) => `제${n}구역`,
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
      headerInfo: (name, t, c) => `${name} 관광지 퀴즈 (총 ${t}문제 / ${c}문제 달성)`,
      empty: "등록된 관광지・퀴즈 데이터가 없습니다.",
    },
  };

  const t = labels[lang] || labels.ja;

  try {
    const params = new URLSearchParams({ lang });
    if (currentUser?.id) params.set("user_id", String(currentUser.id));
    if (currentUser?.email) params.set("email", currentUser.email);

    const res = await fetch(`/api/mypage_progress.php?${params.toString()}`, {
      credentials: "include",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const areas = data.areas || [];

    if (areas.length === 0) {
      container.innerHTML = `<div style="padding:20px;text-align:center;color:#64748b;">${t.empty}</div>`;
      return;
    }

    container.innerHTML = areas.map((area, idx) => {
      const isOpen = idx === 0;
      const localizedAreaName = typeof KobeLanguage !== "undefined" && typeof KobeLanguage.text === "function"
        ? KobeLanguage.text(area.area_name)
        : area.area_name;
      const spotsHtml = area.spots.map((spot) => {
        const badgeText = spot.passed ? t.pass : (spot.answered_count > 0 ? t.retry : t.unattempted);
        const badgeStyle = spot.passed
          ? ""
          : (spot.answered_count > 0
              ? 'style="background:#fef3c7;color:#b45309;"'
              : 'style="background:#e2e8f0;color:#475569;"');

        const qBadgesHtml = spot.quizzes.map((q) => {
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
              <div class="spot-title">${escapeHtml(spot.spot_name)}</div>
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

      return `
        <div class="area-item ${isOpen ? "is-open" : ""}">
          <div class="area-row">
            <div class="area-title-group">
              <span class="pin-icon">📍</span>
              <span class="area-num">${t.areaPrefix(area.area_num)}</span>
              <span class="area-name">${escapeHtml(localizedAreaName)}</span>
            </div>
            <div class="area-actions">
              <span class="rate-pill">${t.ratePill(area.correct_quizzes, area.total_quizzes, area.rate)}</span>
              <button class="toggle-btn" onclick="toggleArea(this)">${isOpen ? t.close : t.open}</button>
            </div>
          </div>
          <div class="area-details" style="${isOpen ? "" : "display: none;"}">
            <div class="details-header">
              <span>${t.headerInfo(escapeHtml(localizedAreaName), area.total_quizzes, area.correct_quizzes)}</span>
              ${area.last_date ? `<span>${area.last_date}</span>` : ""}
            </div>
            <div class="spot-grid">
              ${spotsHtml}
            </div>
          </div>
        </div>
      `;
    }).join("");
  } catch (err) {
    console.error("マイページ達成状況の取得エラー:", err);
    container.innerHTML = `<div style="padding:20px;text-align:center;color:#dc2626;">データの読み込みに失敗しました</div>`;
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

window.addEventListener("DOMContentLoaded", async () => {
  const user = await updateCurrentUserUI();
  await loadMypageAreas(user);

  document.addEventListener("change", (event) => {
    if (event.target && event.target.matches("[data-language]")) {
      setTimeout(() => loadMypageAreas(user), 0);
    }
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