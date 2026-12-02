    function toggleArea(button) {
      const areaItem = button.closest('.area-item');
      const isOpen = areaItem.classList.toggle('is-open');
      button.textContent = isOpen ? '閉じる' : '解除';
    }
    async function updateCurrentUserUI() {

  function toggleArea(button) {
    const areaItem = button.closest('.area-item');
    const isOpen = areaItem.classList.toggle('is-open');
    button.textContent = isOpen ? '閉じる' : '解除';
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
      nameEl.textContent = data.user.name || "名前未設定";
      emailEl.textContent = data.user.email || "";
      badgeEl.textContent = "Googleアカウント連携中";
      badgeEl.style.backgroundColor = "#ecfdf5";
      badgeEl.style.color = "#059669";
      if (logoutBtn) logoutBtn.style.display = "inline-block";
      const photoUrl = data.user.picture || data.user.avatar || data.user.photoURL;
      if (photoUrl && avatarImg && defaultSvg) {
        avatarImg.src = photoUrl;
        avatarImg.style.display = "block";
        defaultSvg.style.display = "none";
      }
    } else {
      nameEl.textContent = "ゲストユーザー";
      emailEl.textContent = "未連携";
      badgeEl.textContent = "未連携";
      badgeEl.style.backgroundColor = "var(--surface-container-low)";
      badgeEl.style.color = "var(--text-sub)";
      if (logoutBtn) logoutBtn.style.display = "none";
    }
  } catch (err) {
    console.error("ログイン状態の取得に失敗しました:", err);
  }
}

async function logoutAccount() {
  if (!confirm("Googleアカウントの連携を解除してログアウトしますか？")) {
    return;
  }

  // ログアウト用エンドポイントがある場合は呼び出し（なければセッション破棄APIを作成）
  try {
    await fetch("/api/auth/logout.php", {
      method: "POST",
      credentials: "include",
    });
  } catch (err) {
    console.error("ログアウト処理に失敗しました:", err);
  }

  localStorage.removeItem("linkedGoogleAccount");
  await updateCurrentUserUI();
}

window.addEventListener("DOMContentLoaded", () => {
  updateCurrentUserUI();

  // ⇅ ボタン：既存のGoogleログイン開始へ遷移
  const switchBtn = document.getElementById("switchGoogleAccountBtn");
  if (switchBtn) {
    switchBtn.addEventListener("click", () => {
      window.location.href = "/api/auth/google/login.php?from=mypage&src=script.js";
    });
  }

  // ログアウトボタン
  const logoutBtn = document.getElementById("logoutGoogleBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutAccount);
  }
});