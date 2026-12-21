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
        // ニックネーム確認に失敗した場合は画面を止めない（従来動作）
      }

      // ログイン済みなら画面を表示（再読み込みしてもそのまま留まる）
      document.documentElement.style.visibility = "visible";
    } catch (err) {
      console.error("認証チェックエラー:", err);
      window.location.replace("/index.html");
    }
  }

  enforceLogin();
})();