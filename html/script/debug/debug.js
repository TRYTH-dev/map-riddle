(() => {
  "use strict";

  try {
    // G1. ホスト名ガード（ステージングおよびローカル確認用ホストのみ許可）
    const ALLOWED_HOSTS = new Set([
      "stage-map-riddle.zyuuuukak1n.dev",
      "localhost",
      "127.0.0.1",
    ]);
    if (!ALLOWED_HOSTS.has(window.location.hostname)) {
      return;
    }

    const ADMIN_EMAIL = "tryth.dev@gmail.com";
    const KEY_PANEL_OPEN = "debug_panel_open";

    const onBodyReady = (fn) => {
      if (document.body) {
        fn();
      } else {
        document.addEventListener("DOMContentLoaded", fn, { once: true });
      }
    };

    // D2. 環境バッジ（G1合格時は管理者・一般・未ログインを問わず左上にSTAGING帯を表示）
    onBodyReady(() => {
      if (!document.body || document.getElementById("debug-staging-banner")) return;
      const banner = document.createElement("div");
      banner.id = "debug-staging-banner";
      banner.className = "debug-staging-banner";
      banner.textContent = "STAGING";
      banner.setAttribute("aria-hidden", "true");
      document.body.appendChild(banner);
    });

    const safeGetStorage = (key, fallback = null) => {
      try {
        const v = localStorage.getItem(key);
        return v !== null ? v : fallback;
      } catch (_) {
        return fallback;
      }
    };

    const safeSetStorage = (key, value) => {
      try {
        localStorage.setItem(key, String(value));
      } catch (_) {
        // ignore storage failures
      }
    };

    const initAdminDebugUI = (currentUser) => {
      const mount = () => {
        if (!document.body || document.getElementById("debug-toggle-btn")) return;

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.id = "debug-toggle-btn";
        toggleBtn.className = "debug-toggle-btn";
        toggleBtn.textContent = "🛠 DEBUG";

        const panel = document.createElement("aside");
        panel.id = "debug-panel";
        panel.className = "debug-panel";
        panel.setAttribute("aria-label", "デバッグパネル");

        const header = document.createElement("div");
        header.className = "debug-panel-header";

        const title = document.createElement("span");
        title.className = "debug-panel-title";
        title.textContent = "🛠 STAGING DEBUG";

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "debug-panel-close";
        closeBtn.textContent = "閉じる";

        header.appendChild(title);
        header.appendChild(closeBtn);

        const body = document.createElement("div");
        body.className = "debug-panel-body";
        body.id = "debug-panel-body";

        const infoSec = document.createElement("div");
        infoSec.className = "debug-section";
        const infoTitle = document.createElement("div");
        infoTitle.className = "debug-section-title";
        infoTitle.textContent = "Admin Session";
        const infoText = document.createElement("div");
        infoText.textContent = `${currentUser.name || ""} (${currentUser.email || ""})`;
        infoSec.appendChild(infoTitle);
        infoSec.appendChild(infoText);
        body.appendChild(infoSec);

        panel.appendChild(header);
        panel.appendChild(body);

        const applyPanelOpen = (isOpen) => {
          panel.classList.toggle("is-open", isOpen);
          toggleBtn.setAttribute("aria-expanded", String(isOpen));
          safeSetStorage(KEY_PANEL_OPEN, isOpen ? "true" : "false");
        };

        toggleBtn.addEventListener("click", () => {
          applyPanelOpen(!panel.classList.contains("is-open"));
        });
        closeBtn.addEventListener("click", () => applyPanelOpen(false));

        document.body.appendChild(toggleBtn);
        document.body.appendChild(panel);
        applyPanelOpen(safeGetStorage(KEY_PANEL_OPEN, "false") === "true");
      };

      if (document.body) {
        mount();
      } else {
        document.addEventListener("DOMContentLoaded", mount, { once: true });
      }
    };

    // G2. 管理アカウントガード（サーバー側 retarn.php で本人確認）
    fetch("/api/retarn.php", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const email = (data?.user?.email || "").trim().toLowerCase();
        if (data?.isLinked === true && email === ADMIN_EMAIL) {
          initAdminDebugUI(data.user);
        }
      })
      .catch((err) => {
        console.warn("Debug auth check skipped:", err);
      });
  } catch (err) {
    console.warn("Debug initialization failed:", err);
  }
})();
