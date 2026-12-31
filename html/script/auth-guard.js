(function () {
  // 1. 公開ページ（ログイン画面・規約など）では動かさない
  const PUBLIC_PAGES = ["/", "/index.html", "/terms.html", "/privacy.html", "/delete-account.html"];
  const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";

  if (PUBLIC_PAGES.some((page) => currentPath === page || currentPath.endsWith(page))) {
    document.documentElement.style.visibility = "visible";
    return;
  }

  // 2. 認証確認が終わるまで画面を隠す
  document.documentElement.style.visibility = "hidden";

  // 2b. 認証確認中であることが分かるよう、auth-guard 自身のローディング表示を出す（Issue #495）。
  // 文書全体を hidden にしているため、オーバーレイ側は visibility:visible を明示して表示する。
  const authLoadingStyle = document.createElement("style");
  authLoadingStyle.textContent = "@keyframes auth-guard-spin{to{transform:rotate(360deg)}}";
  document.documentElement.appendChild(authLoadingStyle);
  const authLoading = document.createElement("div");
  authLoading.id = "auth-guard-loading";
  authLoading.setAttribute("role", "status");
  authLoading.setAttribute("aria-live", "polite");
  authLoading.style.cssText = "visibility:visible;position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#f8fafc;color:#334155;font-family:system-ui,sans-serif;";
  const authSpinner = document.createElement("div");
  authSpinner.style.cssText = "width:38px;height:38px;border-radius:50%;border:4px solid #cbd5e1;border-top-color:#13805b;animation:auth-guard-spin 0.9s linear infinite;";
  const authLoadingText = document.createElement("p");
  authLoadingText.textContent = "読み込み中...";
  authLoadingText.style.cssText = "margin:0;font-size:14px;font-weight:600;";
  const authLoadingHint = document.createElement("p");
  authLoadingHint.textContent = "時間がかかっています。通信状態を確認するか、そのままお待ちください。";
  authLoadingHint.style.cssText = "margin:0;font-size:12px;color:#64748b;display:none;padding:0 24px;text-align:center;";
  authLoading.append(authSpinner, authLoadingText, authLoadingHint);
  document.documentElement.appendChild(authLoading);
  const authLoadingHintTimer = setTimeout(() => { authLoadingHint.style.display = "block"; }, 15000);
  function hideAuthLoading() {
    clearTimeout(authLoadingHintTimer);
    authLoading.remove();
    authLoadingStyle.remove();
  }

  async function enforceLogin() {
    try {
      const res = await fetch("/api/retarn.php", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Accept": "application/json"
        }
      });

      if (!res.ok) {
        throw new Error(`HTTP error: ${res.status}`);
      }

      const data = await res.json();

      // サーバーからの返却内容が「ログイン済み」を示すか厳密に判定
      // （isLinked / loggedIn / status === 'ok' のいずれかが有効で、かつユーザー情報が存在する）
      const hasFlag =
        data?.isLinked === true ||
        data?.isLinked === 1 ||
        data?.isLinked === "1" ||
        data?.loggedIn === true ||
        data?.status === "ok" ||
        data?.status === "success";

      const hasUser = Boolean(
        (data?.user && (data.user.id || data.user.email || data.user.sub || Object.keys(data.user).length > 0)) ||
        data?.email ||
        data?.user_id
      );

      if (!hasFlag && !hasUser) {
        // 未ログインの場合のみログイン画面へ強制移動
        window.location.replace("/index.html");
        return;
      }

      // ニックネーム未登録なら登録画面へ（登録画面自体では止める）
      if (currentPath !== "/nickname.html") {
        try {
          const nickRes = await fetch("/api/ranking_nickname.php", {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: { "Accept": "application/json" }
          });
          if (nickRes.ok) {
            const nickData = await nickRes.json();
            if (!nickData?.nickname) {
              const next = encodeURIComponent(currentPath);
              window.location.replace(`/nickname.html?next=${next}`);
              return;
            }
          }
        } catch (_) {}
        // ニックネーム確認に失敗した場合は画面を止めない（従来動作）
      }

      if (currentPath !== "/tutorial.html" && currentPath !== "/nickname.html") {
        let seen = true;
        let opened = false;
        try {
          seen = localStorage.getItem("kankore_tutorial_seen_v1") === "1";
        } catch (_) {}
        try {
          opened = sessionStorage.getItem("kankore_tutorial_opened_v1") === "1";
        } catch (_) {}
        if (!seen && !opened) {
          try {
            sessionStorage.setItem("kankore_tutorial_opened_v1", "1");
          } catch (_) {}
          window.location.replace("/tutorial.html?next=" + encodeURIComponent(currentPath + window.location.search));
          return;
        }
      }

      // ログイン済みなら画面を表示（再読み込みしてもそのまま留まる）
      hideAuthLoading();
      document.documentElement.style.visibility = "visible";
    } catch (err) {
      console.error("認証チェックエラー:", err);
      window.location.replace("/index.html");
    }
  }

  enforceLogin();
})();