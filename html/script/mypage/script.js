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
      headerInfo: (name, t, c) => `${name}観光スポットクイズ（全${t}問 / ${c}問達成）`,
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
      scoreDisplay: (s) => `Score: <span class="score-highlight">${s} points</span> / 100 points`,
      achieved: (n) => `Passed ${n}x`,
      taken: (n) => `Taken ${n}x`,
      headerInfo: (name, t, c) => `${name} Sightseeing Quiz (${t} questions / ${c} completed)`,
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
      headerInfo: (name, t, c) => `${name}观光景点问答（共${t}题 / ${c}题达成）`,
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
        const localizedSpotName = typeof KobeLanguage !== "undefined" && typeof KobeLanguage.text === "function"
          ? KobeLanguage.text(spot.spot_name)
          : spot.spot_name;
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
              <div class="spot-title">${escapeHtml(localizedSpotName)}</div>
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
    container.innerHTML = `<div style="padding:24px;text-align:center;color:#dc2626;display:flex;flex-direction:column;align-items:center;gap:10px;"><span>データの読み込みに失敗しました</span><button type="button" class="toggle-btn" onclick="window.location.reload()">再読み込み</button></div>`;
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

window.addEventListener("DOMContentLoaded", async () => {
  const user = await updateCurrentUserUI();
  applyProfileEditLanguage();
  applyDeleteAccountLanguage();
  initProfileNameEditor(user);
  initDeleteAccountUI();
  await loadMypageAreas(user);

  document.addEventListener("change", (event) => {
    if (event.target && event.target.matches("[data-language]")) {
      setTimeout(() => {
        applyProfileEditLanguage();
        applyDeleteAccountLanguage();
        loadMypageAreas(user);
      }, 0);
    }
  });

  window.addEventListener("languageChanged", () => {
    applyProfileEditLanguage();
    applyDeleteAccountLanguage();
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