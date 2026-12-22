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
      inputInstruction: "確認のため、下の欄に「削除」と入力してください。",
      confirmBtn: "本当に削除する",
      deletingBtn: "削除中…",
      cancelBtn: "キャンセル",
      failErr: "アカウントの削除に失敗しました",
    },
    en: {
      deleteBtn: "Delete Account",
      warning: "All data, including quiz history and badges, will be permanently deleted and cannot be undone.",
      inputInstruction: "To confirm, type “削除” in the field below.",
      confirmBtn: "Delete Permanently",
      deletingBtn: "Deleting...",
      cancelBtn: "Cancel",
      failErr: "Failed to delete account",
    },
    zh: {
      deleteBtn: "删除账号",
      warning: "包括答题记录和徽章在内的所有数据将被永久删除，无法恢复。",
      inputInstruction: "请在下方输入框中输入“削除”以确认。",
      confirmBtn: "确认永久删除",
      deletingBtn: "删除中…",
      cancelBtn: "取消",
      failErr: "删除账号失败",
    },
    ko: {
      deleteBtn: "계정 삭제",
      warning: "퀴즈 기록과 배지를 포함한 모든 데이터가 영구 삭제되며 복구할 수 없습니다.",
      inputInstruction: "확인을 위해 아래 입력란에 “削除”를 입력하세요.",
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
  const instructionEl = document.getElementById("deleteConfirmInstruction");
  if (instructionEl && instructionEl.textContent !== l.inputInstruction) instructionEl.textContent = l.inputInstruction;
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

const AVATAR_BASE_FRONT_IMAGE = "assets/avatar_parts/base_front.png";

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
  const confirmInput = document.getElementById("deleteConfirmInput");
  if (!deleteBtn || !confirmBox || !confirmBtn || !cancelBtn || !errorEl || !confirmInput) return;

  // 確認入力のワードは全言語共通で「削除」（サーバー側でも同じ文字列を必須とする）
  const CONFIRM_TEXT = "削除";

  function resetConfirmInput() {
    confirmInput.value = "";
    confirmBtn.disabled = true;
  }

  confirmInput.addEventListener("input", () => {
    confirmBtn.disabled = confirmInput.value !== CONFIRM_TEXT;
  });

  deleteBtn.addEventListener("click", () => {
    errorEl.style.display = "none";
    resetConfirmInput();
    confirmBox.style.display = "flex";
    confirmBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    confirmInput.focus({ preventScroll: true });
  });

  cancelBtn.addEventListener("click", () => {
    errorEl.style.display = "none";
    resetConfirmInput();
    confirmBox.style.display = "none";
  });

  confirmBtn.addEventListener("click", async () => {
    if (confirmInput.value !== CONFIRM_TEXT) return;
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
        body: JSON.stringify({ confirm: true, confirm_text: confirmInput.value }),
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
      window.location.href = "/index.html?account_deleted=1";
    } catch (err) {
      console.error("アカウント削除エラー:", err);
      errorEl.textContent = l.failErr;
      errorEl.style.display = "block";
    } finally {
      confirmBtn.disabled = confirmInput.value !== CONFIRM_TEXT;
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
  return "";
}

function createAvatarLayerImgElement(src) {
  const img = document.createElement("img");
  img.className = "avatar-layer-img";
  img.alt = "";
  img.src = src;
  img.addEventListener("error", () => {
    img.style.display = "none";
  });
  return img;
}

function renderLayerStackFromList(containerEl, layerPaths) {
  if (!containerEl) return;
  const safePaths = Array.isArray(layerPaths) && layerPaths.length > 0
    ? layerPaths.map((p) => resolveMypageAvatarImageUrl(p)).filter(Boolean)
    : [AVATAR_BASE_FRONT_IMAGE];

  containerEl.innerHTML = "";
  safePaths.forEach((src, index) => {
    const img = createAvatarLayerImgElement(src);
    img.style.zIndex = String(index);
    containerEl.appendChild(img);
  });
}

async function loadProfileAvatarPreview(currentUser = null) {
  const gameAvatarEl = document.getElementById("gameAvatarPreview");
  if (!gameAvatarEl || !currentUser) return;

  try {
    const res = await fetch("api/avatar/list.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !data.logged_in) {
      return;
    }

    const layers = Array.isArray(data.preview_layers) && data.preview_layers.length > 0
      ? data.preview_layers
      : [AVATAR_BASE_FRONT_IMAGE];
    renderLayerStackFromList(gameAvatarEl, layers);
  } catch (err) {
    console.warn("アバタープレビュー取得スキップ:", err);
  }
}

let progressLanguage;
let renderProgressXp;
let progressBonus;

function renderProgressBonus(t) {
  const block = document.getElementById("progressBonus");
  if (!block) return;
  block.replaceChildren();
  block.hidden = true;
  const bonus = progressBonus;
  if (!bonus) return;

  const line = text => {
    const row = document.createElement("div");
    row.textContent = text;
    block.append(row);
  };
  if (Number.isInteger(bonus.today_clears)) {
    let today = t("progress_today").replace("{n}", bonus.today_clears);
    if (bonus.next_daily_stage === null) {
      today += " · " + t("progress_all");
    } else if (Number.isInteger(bonus.next_daily_stage) && Number.isInteger(bonus.to_next_daily_stage)) {
      today += " · " + t("progress_stage").replace("{n}", bonus.next_daily_stage)
        .replace("{left}", bonus.to_next_daily_stage);
    }
    line(today);
  }
  if (Number.isInteger(bonus.streak_days)) {
    let streak = t("progress_streak").replace("{n}", bonus.streak_days);
    if (Number.isInteger(bonus.next_streak_milestone)) {
      streak += " · " + t("progress_milestone").replace("{n}", bonus.next_streak_milestone);
    }
    line(streak);
  }
  if (Array.isArray(bonus.conquests)) {
    line(t("progress_conquests"));
    if (!bonus.conquests.length) line(t("progress_none"));
    for (const entry of bonus.conquests) {
      if (typeof entry?.name !== "string" || !entry.name.trim()) continue;
      const date = typeof entry.achieved_at === "string" ? entry.achieved_at.slice(0, 10) : "";
      line(date ? `${entry.name} (${date})` : entry.name);
    }
  }
  block.hidden = !block.childElementCount;
}

function applyProgressLanguage(lang = getMypageLang()) {
  progressLanguage = lang;
  const t = key => window.progressText(key, lang);
  document.querySelectorAll('[data-i18n^="progress_"]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  document.getElementById("gameAvatarPreview")?.setAttribute("aria-label", t("progress_avatar"));
  renderProgressXp?.(t);
  renderProgressBonus(t);
}

async function loadProfileProgress(currentUser = null) {
  const blockEl = document.getElementById("profileProgressBlock");
  const levelEl = document.getElementById("progressLevel");
  const coinsEl = document.getElementById("progressBalance");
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

    let percent = 100;
    if (nextLevelXp !== null && nextLevelXp > levelXpBase) {
      percent = Math.max(0, Math.min(100, ((xpTotal - levelXpBase) / (nextLevelXp - levelXpBase)) * 100));
    }

    const gameAvatarEl = document.getElementById("gameAvatarPreview");
    if (gameAvatarEl && gameAvatarEl.childElementCount === 0) {
      renderLayerStackFromList(gameAvatarEl, [AVATAR_BASE_FRONT_IMAGE]);
    }
    if (levelEl) levelEl.textContent = `Lv ${level}`;
    if (coinsEl) coinsEl.textContent = coins.toLocaleString("ja-JP");
    if (barEl) barEl.style.width = `${percent.toFixed(1)}%`;
    if (barWrapEl) barWrapEl.setAttribute("aria-valuenow", String(Math.round(percent)));
    renderProgressXp = t => {
      const label = nextLevelXp === null
        ? t("progress_max")
        : t("progress_next").replace("{xp}", (xpToNext ?? 0).toLocaleString("ja-JP"));
      if (xpTextEl) xpTextEl.textContent = `${xpTotal.toLocaleString("ja-JP")} XP (${label})`;
    };
    applyProgressLanguage(progressLanguage);

    blockEl.style.display = "flex";
    fetch("api/mypage_progress.php", { credentials: "include", cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(result => {
        progressBonus = result?.bonus;
        renderProgressBonus(key => window.progressText(key, progressLanguage));
      })
      .catch(err => console.warn("ボーナス取得スキップ:", err));
  } catch (err) {
    console.warn("プロフィール進捗サマリー取得スキップ:", err);
    blockEl.style.display = "none";
  }
}

window.addEventListener("DOMContentLoaded", async () => {
  const hidePageLoading = () => {
    const el = document.getElementById("pageLoading");
    if (el) el.style.display = "none";
  };

  try {
    const user = await updateCurrentUserUI();
    applyProfileEditLanguage();
    applyDeleteAccountLanguage();
    initProfileNameEditor(user);
    initDeleteAccountUI();
    initSpotAdminLink();
    applyProgressLanguage();
    loadProfileProgress(user);
    loadProfileAvatarPreview(user);
  } finally {
    hidePageLoading();
  }

  document.addEventListener("change", (event) => {
    if (event.target && event.target.matches("[data-language]")) {
      setTimeout(() => {
        applyProgressLanguage(event.target.value);
        applyProfileEditLanguage();
        applyDeleteAccountLanguage();
      }, 0);
    }
  });

  window.addEventListener("languageChanged", event => {
    applyProgressLanguage(event.detail?.lang);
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