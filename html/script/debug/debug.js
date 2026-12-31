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
    const KEY_MOCK_ENABLED = "debug_mock_enabled";
    const KEY_MOCK_LAT = "debug_mock_lat";
    const KEY_MOCK_LNG = "debug_mock_lng";
    const KEY_GEO_ERROR = "debug_geo_error";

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

    // D3. Geolocation 透過プロキシ（map.js 等の即時 watchPosition 登録より先に差し替える）
    const geo = navigator.geolocation;
    const origGetCurrent = geo && typeof geo.getCurrentPosition === "function"
      ? geo.getCurrentPosition.bind(geo)
      : null;
    const origWatchPosition = geo && typeof geo.watchPosition === "function"
      ? geo.watchPosition.bind(geo)
      : null;
    const origClearWatch = geo && typeof geo.clearWatch === "function"
      ? geo.clearWatch.bind(geo)
      : null;

    let authState = "pending"; // "pending" | "admin" | "denied"
    const pendingGeoOps = [];
    // 認証チェックが詰まっても位置情報が止まらないよう、保留キューの解放は1回だけ・時間制限付きにする
    const GEO_AUTH_TIMEOUT_MS = 3000;
    let pendingGeoFlushed = false;
    let nextWatchId = 1;
    const activeWatchers = new Map(); // watchId -> { success, error, options, realWatchId }
    const coordListeners = new Set();

    const getMockCoords = () => {
      const enabled = safeGetStorage(KEY_MOCK_ENABLED, "false") === "true";
      const lat = Number(safeGetStorage(KEY_MOCK_LAT, ""));
      const lng = Number(safeGetStorage(KEY_MOCK_LNG, ""));
      const valid =
        enabled &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;
      return { enabled: valid, lat, lng };
    };

    const buildMockPosition = (lat, lng) => ({
      coords: {
        latitude: lat,
        longitude: lng,
        accuracy: 10,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
      },
      timestamp: Date.now(),
    });

    const isGeoErrorEnabled = () => safeGetStorage(KEY_GEO_ERROR, "false") === "true";

    const buildGeoDeniedError = () => ({
      code: 1,
      message: "User denied Geolocation",
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
    });

    const notifyCoordListeners = (pos, isMock) => {
      coordListeners.forEach((cb) => {
        try {
          cb(pos, isMock);
        } catch (_) {
          // ignore listener errors
        }
      });
    };

    const executeGetCurrent = (success, error, options) => {
      if (isGeoErrorEnabled()) {
        if (typeof error === "function") {
          setTimeout(() => error(buildGeoDeniedError()), 0);
        }
        return;
      }
      const mock = getMockCoords();
      if (mock.enabled) {
        const pos = buildMockPosition(mock.lat, mock.lng);
        notifyCoordListeners(pos, true);
        if (typeof success === "function") {
          setTimeout(() => success(pos), 0);
        }
        return;
      }
      if (origGetCurrent) {
        origGetCurrent(
          (pos) => {
            notifyCoordListeners(pos, false);
            if (typeof success === "function") success(pos);
          },
          error,
          options
        );
      } else if (typeof error === "function") {
        error({ code: 2, message: "Geolocation unavailable" });
      }
    };

    const startWatchEntry = (watchId, entry) => {
      if (isGeoErrorEnabled()) {
        if (typeof entry.error === "function") {
          setTimeout(() => {
            if (activeWatchers.has(watchId)) entry.error(buildGeoDeniedError());
          }, 0);
        }
        return;
      }
      const mock = getMockCoords();
      if (mock.enabled) {
        const pos = buildMockPosition(mock.lat, mock.lng);
        notifyCoordListeners(pos, true);
        if (typeof entry.success === "function") {
          setTimeout(() => {
            if (activeWatchers.has(watchId)) entry.success(pos);
          }, 0);
        }
        return;
      }
      if (origWatchPosition) {
        entry.realWatchId = origWatchPosition(
          (pos) => {
            notifyCoordListeners(pos, false);
            if (typeof entry.success === "function") entry.success(pos);
          },
          entry.error,
          entry.options
        );
      }
    };

    const notifyAllWatchersWithMock = () => {
      const mock = getMockCoords();
      if (!mock.enabled) return;
      const pos = buildMockPosition(mock.lat, mock.lng);
      notifyCoordListeners(pos, true);
      activeWatchers.forEach((entry) => {
        if (typeof entry.success === "function") {
          try {
            entry.success(pos);
          } catch (_) {
            // ignore callback errors
          }
        }
      });
    };

    const restoreRealGeolocation = () => {
      if (!geo) return;
      try {
        delete geo.getCurrentPosition;
        delete geo.watchPosition;
        delete geo.clearWatch;
      } catch (_) {
        if (origGetCurrent) geo.getCurrentPosition = origGetCurrent;
        if (origWatchPosition) geo.watchPosition = origWatchPosition;
        if (origClearWatch) geo.clearWatch = origClearWatch;
      }
    };

    // 保留中キューを管理者向け実行で解放する（認証が admin で確定したとき）
    const flushPendingGeoOpsAsAdmin = () => {
      if (pendingGeoFlushed) return;
      pendingGeoFlushed = true;
      while (pendingGeoOps.length > 0) {
        const op = pendingGeoOps.shift();
        if (op.type === "get") {
          executeGetCurrent(op.success, op.error, op.options);
        } else if (op.type === "watch" && activeWatchers.has(op.watchId)) {
          startWatchEntry(op.watchId, op.entry);
        }
      }
    };

    // 保留中キューをネイティブ実装へそのまま流す（認証が denied / 失敗 / 時間切れのとき）
    const flushPendingGeoOpsToNative = () => {
      if (pendingGeoFlushed) return;
      pendingGeoFlushed = true;
      restoreRealGeolocation();
      while (pendingGeoOps.length > 0) {
        const op = pendingGeoOps.shift();
        if (op.type === "get" && origGetCurrent) {
          origGetCurrent(op.success, op.error, op.options);
        } else if (op.type === "watch" && origWatchPosition && activeWatchers.has(op.watchId)) {
          op.entry.realWatchId = origWatchPosition(op.entry.success, op.entry.error, op.entry.options);
        }
      }
    };

    if (geo && origGetCurrent && origWatchPosition && origClearWatch) {
      try {
        geo.getCurrentPosition = (success, error, options) => {
          if (authState === "pending") {
            pendingGeoOps.push({ type: "get", success, error, options });
            return;
          }
          if (authState === "denied") {
            origGetCurrent(success, error, options);
            return;
          }
          executeGetCurrent(success, error, options);
        };

        geo.watchPosition = (success, error, options) => {
          const watchId = nextWatchId++;
          const entry = { success, error, options, realWatchId: null };
          activeWatchers.set(watchId, entry);
          if (authState === "pending") {
            pendingGeoOps.push({ type: "watch", watchId, entry });
          } else if (authState === "denied") {
            entry.realWatchId = origWatchPosition(success, error, options);
          } else {
            startWatchEntry(watchId, entry);
          }
          return watchId;
        };

        geo.clearWatch = (watchId) => {
          const entry = activeWatchers.get(watchId);
          if (entry) {
            if (entry.realWatchId !== null) {
              origClearWatch(entry.realWatchId);
            }
            activeWatchers.delete(watchId);
          } else {
            origClearWatch(watchId);
          }
        };
      } catch (geoErr) {
        console.warn("Debug geolocation proxy skipped:", geoErr);
      }
    }

    // 共通 距離計算＆API経由spots取得（D3/D5/D6 用）
    const calculateDistanceMeters = (lat1, lng1, lat2, lng2) => {
      const earthRadiusM = 6371000;
      const toRad = (deg) => (deg * Math.PI) / 180;
      const dLat = toRad(lat2 - lat1);
      const dLng = toRad(lng2 - lng1);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
      return earthRadiusM * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
    };

    let cachedSpotsPromise = null;
    const loadUnifiedSpots = () => {
      if (cachedSpotsPromise) return cachedSpotsPromise;
      cachedSpotsPromise = (async () => {
        const byId = new Map();
        try {
          const apiRes = await fetch("/api/spots.php", { credentials: "include", cache: "no-store" });
          if (apiRes.ok) {
            const data = await apiRes.json();
            for (const sp of data?.spots || []) {
              const id = Number(sp.spot_id);
              const lat = Number(sp.latitude);
              const lng = Number(sp.longitude);
              if (id > 0 && Number.isFinite(lat) && Number.isFinite(lng)) {
                byId.set(id, { id, name: sp.name || `Spot ${id}`, lat, lng, source: "api" });
              }
            }
          }
        } catch (err) {
          console.warn("Debug API spots load failed:", err);
        }

        return Array.from(byId.values()).sort((a, b) => a.id - b.id);
      })();
      return cachedSpotsPromise;
    };

    const initAdminDebugUI = (currentUser) => {
      onBodyReady(() => {
        if (!document.body || document.getElementById("debug-toggle-btn")) return;

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.id = "debug-toggle-btn";
        toggleBtn.className = "debug-toggle-btn";

        const syncToggleBtnLabel = () => {
          const isMock = getMockCoords().enabled;
          toggleBtn.classList.toggle("is-mocking", isMock);
          toggleBtn.textContent = isMock ? "🛠 DEBUG（MOCK中）" : "🛠 DEBUG";
        };
        syncToggleBtnLabel();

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

        // Admin info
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

        // D3. 位置モックセクション
        const mockSec = document.createElement("div");
        mockSec.className = "debug-section";
        const mockTitle = document.createElement("div");
        mockTitle.className = "debug-section-title";
        mockTitle.textContent = "位置モック (D3)";
        mockSec.appendChild(mockTitle);

        const mockToggleRow = document.createElement("label");
        mockToggleRow.className = "debug-label";
        const mockCheckbox = document.createElement("input");
        mockCheckbox.type = "checkbox";
        mockCheckbox.id = "debug-mock-enabled";
        mockCheckbox.checked = getMockCoords().enabled;
        const mockToggleLabel = document.createElement("span");
        mockToggleLabel.textContent = "位置情報モックを有効にする";
        mockToggleRow.appendChild(mockCheckbox);
        mockToggleRow.appendChild(mockToggleLabel);
        mockSec.appendChild(mockToggleRow);

        const spotSelect = document.createElement("select");
        spotSelect.id = "debug-spot-select";
        spotSelect.className = "debug-select";
        const defaultOpt = document.createElement("option");
        defaultOpt.value = "";
        defaultOpt.textContent = "スポット一覧を読み込み中…";
        spotSelect.appendChild(defaultOpt);
        mockSec.appendChild(spotSelect);

        const coordPair = document.createElement("div");
        coordPair.className = "debug-input-pair";
        const latInput = document.createElement("input");
        latInput.type = "number";
        latInput.step = "any";
        latInput.id = "debug-mock-lat";
        latInput.className = "debug-input";
        latInput.placeholder = "緯度 (lat)";
        latInput.value = safeGetStorage(KEY_MOCK_LAT, "");
        const lngInput = document.createElement("input");
        lngInput.type = "number";
        lngInput.step = "any";
        lngInput.id = "debug-mock-lng";
        lngInput.className = "debug-input";
        lngInput.placeholder = "経度 (lng)";
        lngInput.value = safeGetStorage(KEY_MOCK_LNG, "");
        coordPair.appendChild(latInput);
        coordPair.appendChild(lngInput);
        mockSec.appendChild(coordPair);

        const mockBtnRow = document.createElement("div");
        mockBtnRow.className = "debug-row";
        const applyBtn = document.createElement("button");
        applyBtn.type = "button";
        applyBtn.id = "debug-mock-apply";
        applyBtn.className = "debug-btn debug-btn-primary";
        applyBtn.textContent = "セット";
        const clearMockBtn = document.createElement("button");
        clearMockBtn.type = "button";
        clearMockBtn.id = "debug-mock-clear";
        clearMockBtn.className = "debug-btn";
        clearMockBtn.textContent = "モック解除";
        const reloadRealBtn = document.createElement("button");
        reloadRealBtn.type = "button";
        reloadRealBtn.id = "debug-mock-reload";
        reloadRealBtn.className = "debug-btn";
        reloadRealBtn.textContent = "再読み込み";
        reloadRealBtn.style.display = "none";
        mockBtnRow.appendChild(applyBtn);
        mockBtnRow.appendChild(clearMockBtn);
        mockBtnRow.appendChild(reloadRealBtn);
        mockSec.appendChild(mockBtnRow);

        const mockStatus = document.createElement("div");
        mockStatus.id = "debug-mock-status";
        mockStatus.className = "debug-status-msg";
        mockSec.appendChild(mockStatus);

        const setMockStatus = (msg, kind = "") => {
          mockStatus.textContent = msg;
          mockStatus.className = "debug-status-msg" + (kind ? ` ${kind}` : "");
        };

        const applyMockCoords = (latVal, lngVal, enableMock = true) => {
          const lat = Number(latVal);
          const lng = Number(lngVal);
          if (
            latVal === "" ||
            lngVal === "" ||
            !Number.isFinite(lat) ||
            !Number.isFinite(lng) ||
            lat < -90 ||
            lat > 90 ||
            lng < -180 ||
            lng > 180
          ) {
            setMockStatus("有効な緯度(-90〜90)・経度(-180〜180)を入力してください。", "is-error");
            return false;
          }
          safeSetStorage(KEY_MOCK_LAT, String(lat));
          safeSetStorage(KEY_MOCK_LNG, String(lng));
          safeSetStorage(KEY_MOCK_ENABLED, enableMock ? "true" : "false");
          latInput.value = String(lat);
          lngInput.value = String(lng);
          mockCheckbox.checked = enableMock;
          reloadRealBtn.style.display = "none";
          syncToggleBtnLabel();
          if (enableMock) {
            notifyAllWatchersWithMock();
            setMockStatus(`モック座標をセットしました (${lat.toFixed(6)}, ${lng.toFixed(6)})`, "is-ok");
          }
          return true;
        };

        mockCheckbox.addEventListener("change", () => {
          if (mockCheckbox.checked) {
            if (!applyMockCoords(latInput.value.trim(), lngInput.value.trim(), true)) {
              mockCheckbox.checked = false;
              safeSetStorage(KEY_MOCK_ENABLED, "false");
              syncToggleBtnLabel();
            }
          } else {
            safeSetStorage(KEY_MOCK_ENABLED, "false");
            syncToggleBtnLabel();
            reloadRealBtn.style.display = "inline-block";
            setMockStatus("モックOFF。実GPSに戻すには再読み込みしてください。");
          }
        });

        applyBtn.addEventListener("click", () => {
          applyMockCoords(latInput.value.trim(), lngInput.value.trim(), true);
        });

        clearMockBtn.addEventListener("click", () => {
          safeSetStorage(KEY_MOCK_ENABLED, "false");
          mockCheckbox.checked = false;
          syncToggleBtnLabel();
          reloadRealBtn.style.display = "inline-block";
          setMockStatus("モックを解除しました。実GPSに戻すには再読み込みしてください。");
        });

        reloadRealBtn.addEventListener("click", () => {
          window.location.reload();
        });

        loadUnifiedSpots().then((spots) => {
          spotSelect.innerHTML = "";
          const placeholder = document.createElement("option");
          placeholder.value = "";
          placeholder.textContent = `-- スポットを選択 (${spots.length}件) --`;
          spotSelect.appendChild(placeholder);
          for (const sp of spots) {
            const opt = document.createElement("option");
            opt.value = String(sp.id);
            opt.textContent = `${sp.id}: ${sp.name}`;
            opt.dataset.lat = String(sp.lat);
            opt.dataset.lng = String(sp.lng);
            spotSelect.appendChild(opt);
          }
        });

        spotSelect.addEventListener("change", () => {
          const opt = spotSelect.selectedOptions[0];
          if (!opt || !opt.value) return;
          applyMockCoords(opt.dataset.lat, opt.dataset.lng, true);
        });

        body.appendChild(mockSec);

        // D4. 位置エラー再現トグル
        const geoErrSec = document.createElement("div");
        geoErrSec.className = "debug-section";
        const geoErrTitle = document.createElement("div");
        geoErrTitle.className = "debug-section-title";
        geoErrTitle.textContent = "位置エラー再現 (D4)";
        geoErrSec.appendChild(geoErrTitle);

        const geoErrRow = document.createElement("label");
        geoErrRow.className = "debug-label";
        const geoErrCheckbox = document.createElement("input");
        geoErrCheckbox.type = "checkbox";
        geoErrCheckbox.id = "debug-geo-error";
        geoErrCheckbox.checked = isGeoErrorEnabled();
        const geoErrLabel = document.createElement("span");
        geoErrLabel.textContent = "位置エラーを再現（モックより優先）";
        geoErrRow.appendChild(geoErrCheckbox);
        geoErrRow.appendChild(geoErrLabel);
        geoErrSec.appendChild(geoErrRow);

        const geoErrStatus = document.createElement("div");
        geoErrStatus.className = "debug-status-msg";
        geoErrStatus.textContent = geoErrCheckbox.checked
          ? "ON（PERMISSION_DENIED を返却中）"
          : "OFF";
        geoErrSec.appendChild(geoErrStatus);

        geoErrCheckbox.addEventListener("change", () => {
          const enabled = geoErrCheckbox.checked;
          safeSetStorage(KEY_GEO_ERROR, enabled ? "true" : "false");
          geoErrStatus.textContent = enabled
            ? "ON（PERMISSION_DENIED を返却中）"
            : "OFF";
          if (enabled) {
            const errObj = buildGeoDeniedError();
            activeWatchers.forEach((entry) => {
              if (typeof entry.error === "function") {
                try {
                  entry.error(errObj);
                } catch (_) {
                  // ignore callback error
                }
              }
            });
          } else if (getMockCoords().enabled) {
            notifyAllWatchersWithMock();
          }
        });

        body.appendChild(geoErrSec);

        // D6. バッジ操作セクション
        const badgeSec = document.createElement("div");
        badgeSec.className = "debug-section";
        const badgeTitle = document.createElement("div");
        badgeTitle.className = "debug-section-title";
        badgeTitle.textContent = "バッジ操作 (D6)";
        badgeSec.appendChild(badgeTitle);

        const badgeStatus = document.createElement("div");
        badgeStatus.id = "debug-badge-status";
        badgeStatus.className = "debug-status-msg";
        badgeStatus.textContent = "スポット・所持状況を読み込み中…";
        badgeSec.appendChild(badgeStatus);

        const badgeListEl = document.createElement("div");
        badgeListEl.id = "debug-badge-list";
        badgeListEl.className = "debug-badge-list";
        badgeSec.appendChild(badgeListEl);

        const refreshBadgePanel = async () => {
          try {
            const [spots, badgeRes] = await Promise.all([
              loadUnifiedSpots(),
              fetch("/api/get_user_badges.php", { credentials: "include", cache: "no-store" }),
            ]);
            if (!badgeRes.ok) {
              throw new Error(`HTTP ${badgeRes.status}`);
            }
            const badgeJson = await badgeRes.json();
            const acquiredSet = new Set(
              (badgeJson?.badges || []).map((b) => Number(b.spot_id))
            );
            badgeStatus.textContent = `所持: ${acquiredSet.size} / ${spots.length}件`;
            badgeStatus.className = "debug-status-msg";

            badgeListEl.innerHTML = "";
            for (const sp of spots) {
              const has = acquiredSet.has(sp.id);
              const row = document.createElement("div");
              row.className = "debug-badge-row";
              row.dataset.spotId = String(sp.id);

              const nameSpan = document.createElement("span");
              nameSpan.className = "debug-badge-name";
              nameSpan.textContent = `${sp.id}: ${sp.name}`;
              nameSpan.title = `${sp.id}: ${sp.name}`;

              const stateSpan = document.createElement("span");
              stateSpan.className = "debug-badge-state " + (has ? "is-on" : "is-off");
              stateSpan.textContent = has ? "所持" : "未所持";

              const grantBtn = document.createElement("button");
              grantBtn.type = "button";
              grantBtn.className = "debug-btn debug-btn-primary";
              grantBtn.textContent = "付与";
              grantBtn.dataset.action = "grant";

              const revokeBtn = document.createElement("button");
              revokeBtn.type = "button";
              revokeBtn.className = "debug-btn";
              revokeBtn.textContent = "剥奪";
              revokeBtn.dataset.action = "revoke";

              const handleBadgeAction = async (action) => {
                grantBtn.disabled = true;
                revokeBtn.disabled = true;
                try {
                  const res = await fetch("/api/debug_badges.php", {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action, spot_id: sp.id }),
                  });
                  const resJson = await res.json().catch(() => ({}));
                  if (!res.ok || resJson.status !== "ok") {
                    badgeStatus.textContent = `操作失敗: ${resJson.message || `HTTP ${res.status}`}`;
                    badgeStatus.className = "debug-status-msg is-error";
                    return;
                  }
                  await refreshBadgePanel();
                  badgeStatus.textContent = `#${sp.id} を${action === "grant" ? "付与" : "剥奪"}しました (acquired=${resJson.acquired})`;
                  badgeStatus.className = "debug-status-msg is-ok";
                } catch (err) {
                  badgeStatus.textContent = `通信エラー: ${err.message}`;
                  badgeStatus.className = "debug-status-msg is-error";
                } finally {
                  grantBtn.disabled = false;
                  revokeBtn.disabled = false;
                }
              };

              grantBtn.addEventListener("click", () => handleBadgeAction("grant"));
              revokeBtn.addEventListener("click", () => handleBadgeAction("revoke"));

              row.appendChild(nameSpan);
              row.appendChild(stateSpan);
              row.appendChild(grantBtn);
              row.appendChild(revokeBtn);
              badgeListEl.appendChild(row);
            }
          } catch (err) {
            badgeStatus.textContent = `バッジ情報取得失敗: ${err.message}`;
            badgeStatus.className = "debug-status-msg is-error";
          }
        };
        refreshBadgePanel();

        body.appendChild(badgeSec);

        // D7. 進捗リセットセクション
        const resetSec = document.createElement("div");
        resetSec.className = "debug-section";
        const resetTitle = document.createElement("div");
        resetTitle.className = "debug-section-title";
        resetTitle.textContent = "進捗リセット (D7)";
        resetSec.appendChild(resetTitle);

        const resetBtnRow = document.createElement("div");
        resetBtnRow.className = "debug-row";
        const resetLogsBtn = document.createElement("button");
        resetLogsBtn.type = "button";
        resetLogsBtn.id = "debug-reset-logs";
        resetLogsBtn.className = "debug-btn debug-btn-danger";
        resetLogsBtn.textContent = "解答履歴のみ";

        const resetBadgesBtn = document.createElement("button");
        resetBadgesBtn.type = "button";
        resetBadgesBtn.id = "debug-reset-badges";
        resetBadgesBtn.className = "debug-btn debug-btn-danger";
        resetBadgesBtn.textContent = "バッジのみ";

        const resetAllBtn = document.createElement("button");
        resetAllBtn.type = "button";
        resetAllBtn.id = "debug-reset-all";
        resetAllBtn.className = "debug-btn debug-btn-danger";
        resetAllBtn.textContent = "両方リセット";

        resetBtnRow.appendChild(resetLogsBtn);
        resetBtnRow.appendChild(resetBadgesBtn);
        resetBtnRow.appendChild(resetAllBtn);
        resetSec.appendChild(resetBtnRow);

        const resetStatus = document.createElement("div");
        resetStatus.id = "debug-reset-status";
        resetStatus.className = "debug-status-msg";
        resetSec.appendChild(resetStatus);

        let lastKnownStats = null;
        const refreshHooks = new Set();

        const runReset = async (scope) => {
          let confirmMsg = "";
          const lCnt = lastKnownStats?.total_answers;
          const bCnt = lastKnownStats?.total_badges;
          if (scope === "logs") {
            confirmMsg = typeof lCnt === "number"
              ? `自分の解答履歴 ${lCnt} 件を削除します。元に戻せません。実行しますか？`
              : "自分の解答履歴を削除します。元に戻せません。実行しますか？";
          } else if (scope === "badges") {
            confirmMsg = typeof bCnt === "number"
              ? `自分のバッジ ${bCnt} 件を削除します。元に戻せません。実行しますか？`
              : "自分のバッジを削除します。元に戻せません。実行しますか？";
          } else {
            confirmMsg = typeof lCnt === "number" && typeof bCnt === "number"
              ? `自分の解答履歴 ${lCnt} 件・バッジ ${bCnt} 件を削除します。元に戻せません。実行しますか？`
              : "自分の解答履歴とバッジをすべて削除します。元に戻せません。実行しますか？";
          }

          if (!window.confirm(confirmMsg)) {
            return;
          }

          resetLogsBtn.disabled = true;
          resetBadgesBtn.disabled = true;
          resetAllBtn.disabled = true;
          try {
            const res = await fetch("/api/debug_reset.php", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ scope }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.status !== "ok") {
              resetStatus.textContent = `リセット失敗: ${data.message || `HTTP ${res.status}`}`;
              resetStatus.className = "debug-status-msg is-error";
              return;
            }
            resetStatus.textContent = `削除完了 (logs: ${data.deleted_logs}件, badges: ${data.deleted_badges}件)`;
            resetStatus.className = "debug-status-msg is-ok";
            await refreshBadgePanel();
            refreshHooks.forEach((fn) => {
              try {
                fn();
              } catch (_) {
                // ignore hook error
              }
            });
          } catch (err) {
            resetStatus.textContent = `通信エラー: ${err.message}`;
            resetStatus.className = "debug-status-msg is-error";
          } finally {
            resetLogsBtn.disabled = false;
            resetBadgesBtn.disabled = false;
            resetAllBtn.disabled = false;
          }
        };

        resetLogsBtn.addEventListener("click", () => runReset("logs"));
        resetBadgesBtn.addEventListener("click", () => runReset("badges"));
        resetAllBtn.addEventListener("click", () => runReset("all"));

        body.appendChild(resetSec);

        // D8. データ閲覧（生JSON表示）セクション
        const dataSec = document.createElement("div");
        dataSec.className = "debug-section";
        const dataTitle = document.createElement("div");
        dataTitle.className = "debug-section-title";
        dataTitle.textContent = "データ閲覧 (D8)";
        dataSec.appendChild(dataTitle);

        const dataBtnRow = document.createElement("div");
        dataBtnRow.className = "debug-row";
        const btnProgress = document.createElement("button");
        btnProgress.type = "button";
        btnProgress.id = "debug-view-progress";
        btnProgress.className = "debug-btn";
        btnProgress.textContent = "mypage_progress.php";

        const btnStats = document.createElement("button");
        btnStats.type = "button";
        btnStats.id = "debug-view-stats";
        btnStats.className = "debug-btn";
        btnStats.textContent = "stats.php";

        dataBtnRow.appendChild(btnProgress);
        dataBtnRow.appendChild(btnStats);
        dataSec.appendChild(dataBtnRow);

        const jsonPre = document.createElement("pre");
        jsonPre.id = "debug-json-output";
        jsonPre.className = "debug-json-pre";
        jsonPre.textContent = "ボタンを押してJSONを取得してください。";
        dataSec.appendChild(jsonPre);

        let lastDataEndpoint = null;
        const loadStatsQuietly = async () => {
          try {
            const res = await fetch("/api/stats.php", { credentials: "include", cache: "no-store" });
            if (res.ok) {
              const j = await res.json();
              if (j && j.status === "ok") lastKnownStats = j;
            }
          } catch (_) {
            // ignore
          }
        };
        loadStatsQuietly();

        const fetchRawJson = async (label, url) => {
          lastDataEndpoint = { label, url };
          jsonPre.textContent = `${label} を読み込み中…`;
          try {
            const res = await fetch(url, { credentials: "include", cache: "no-store" });
            const text = await res.text();
            if (!res.ok) {
              jsonPre.textContent = `${label}: HTTP ${res.status}\n${text}`;
              return;
            }
            try {
              const parsed = JSON.parse(text);
              if (label === "stats.php" && parsed?.status === "ok") {
                lastKnownStats = parsed;
              }
              jsonPre.textContent = JSON.stringify(parsed, null, 2);
            } catch (_) {
              jsonPre.textContent = text;
            }
          } catch (err) {
            jsonPre.textContent = `${label}: 通信エラー (${err.message})`;
          }
        };

        btnProgress.addEventListener("click", () => fetchRawJson("mypage_progress.php", "/api/mypage_progress.php"));
        btnStats.addEventListener("click", () => fetchRawJson("stats.php", "/api/stats.php"));

        refreshHooks.add(() => {
          loadStatsQuietly();
          if (lastDataEndpoint) {
            fetchRawJson(lastDataEndpoint.label, lastDataEndpoint.url);
          }
        });

        body.appendChild(dataSec);

        // D9. キャッシュ制御セクション
        const cacheSec = document.createElement("div");
        cacheSec.className = "debug-section";
        const cacheTitle = document.createElement("div");
        cacheTitle.className = "debug-section-title";
        cacheTitle.textContent = "キャッシュ制御 (D9)";
        cacheSec.appendChild(cacheTitle);

        const cacheBtnRow = document.createElement("div");
        cacheBtnRow.className = "debug-row";
        const swUnregBtn = document.createElement("button");
        swUnregBtn.type = "button";
        swUnregBtn.id = "debug-sw-unregister";
        swUnregBtn.className = "debug-btn";
        swUnregBtn.textContent = "SW登録解除";

        const cacheClearBtn = document.createElement("button");
        cacheClearBtn.type = "button";
        cacheClearBtn.id = "debug-cache-clear";
        cacheClearBtn.className = "debug-btn";
        cacheClearBtn.textContent = "キャッシュ全削除";

        const hardReloadBtn = document.createElement("button");
        hardReloadBtn.type = "button";
        hardReloadBtn.id = "debug-hard-reload";
        hardReloadBtn.className = "debug-btn debug-btn-primary";
        hardReloadBtn.textContent = "ハードリロード";

        cacheBtnRow.appendChild(swUnregBtn);
        cacheBtnRow.appendChild(cacheClearBtn);
        cacheBtnRow.appendChild(hardReloadBtn);
        cacheSec.appendChild(cacheBtnRow);

        const cacheStatus = document.createElement("div");
        cacheStatus.id = "debug-cache-status";
        cacheStatus.className = "debug-status-msg";
        cacheSec.appendChild(cacheStatus);

        const swSupported = "serviceWorker" in navigator;
        if (!swSupported) {
          cacheStatus.textContent = "Service Worker 非対応";
          swUnregBtn.disabled = true;
          cacheClearBtn.disabled = true;
          hardReloadBtn.disabled = true;
        } else {
          swUnregBtn.addEventListener("click", async () => {
            try {
              const reg = await navigator.serviceWorker.getRegistration();
              if (!reg) {
                cacheStatus.textContent = "登録されている Service Worker はありませんでした。";
                cacheStatus.className = "debug-status-msg";
              } else {
                const ok = await reg.unregister();
                cacheStatus.textContent = ok
                  ? "Service Worker の登録を解除しました。"
                  : "Service Worker の登録解除に失敗しました。";
                cacheStatus.className = ok ? "debug-status-msg is-ok" : "debug-status-msg is-error";
              }
              refreshHooks.forEach((fn) => {
                try { fn(); } catch (_) {}
              });
            } catch (err) {
              cacheStatus.textContent = `SW解除エラー: ${err.message}`;
              cacheStatus.className = "debug-status-msg is-error";
            }
          });

          cacheClearBtn.addEventListener("click", async () => {
            if (!("caches" in window)) {
              cacheStatus.textContent = "Cache Storage 非対応です。";
              cacheStatus.className = "debug-status-msg is-error";
              return;
            }
            try {
              const keys = await caches.keys();
              if (keys.length === 0) {
                cacheStatus.textContent = "削除対象のキャッシュはありません。";
                cacheStatus.className = "debug-status-msg";
              } else {
                await Promise.all(keys.map((k) => caches.delete(k)));
                cacheStatus.textContent = `キャッシュ削除: ${keys.join(", ")}`;
                cacheStatus.className = "debug-status-msg is-ok";
              }
              refreshHooks.forEach((fn) => {
                try { fn(); } catch (_) {}
              });
            } catch (err) {
              cacheStatus.textContent = `キャッシュ削除エラー: ${err.message}`;
              cacheStatus.className = "debug-status-msg is-error";
            }
          });

          hardReloadBtn.addEventListener("click", () => {
            window.location.reload();
          });
        }

        body.appendChild(cacheSec);

        // D10. 言語クイック切替セクション
        const langSec = document.createElement("div");
        langSec.className = "debug-section";
        const langTitle = document.createElement("div");
        langTitle.className = "debug-section-title";
        langTitle.textContent = "言語クイック切替 (D10)";
        langSec.appendChild(langTitle);

        const langBtnRow = document.createElement("div");
        langBtnRow.className = "debug-row";
        const langs = ["ja", "zh-CN", "ko", "en"];
        const langButtons = [];

        const langStatus = document.createElement("div");
        langStatus.id = "debug-lang-status";
        langStatus.className = "debug-status-msg";

        const langReloadBtn = document.createElement("button");
        langReloadBtn.type = "button";
        langReloadBtn.id = "debug-lang-reload";
        langReloadBtn.className = "debug-btn debug-btn-primary";
        langReloadBtn.textContent = "再読み込み";
        langReloadBtn.style.display = "none";
        langReloadBtn.addEventListener("click", () => window.location.reload());

        const applyLang = (nextLang) => {
          const selectEl = document.querySelector("[data-language]");
          if (selectEl) {
            selectEl.value = nextLang;
            selectEl.dispatchEvent(new Event("change", { bubbles: true }));
            langStatus.textContent = `言語を ${nextLang} に切り替えました。`;
            langStatus.className = "debug-status-msg is-ok";
            langReloadBtn.style.display = "none";
          } else {
            safeSetStorage("kobe_language", nextLang);
            try {
              document.cookie = `kobe_language=${nextLang}; Path=/; SameSite=Lax; Max-Age=31536000`;
            } catch (_) {
              // ignore cookie error
            }
            langStatus.textContent = `${nextLang} を保存しました。再読み込みで反映されます。`;
            langStatus.className = "debug-status-msg";
            langReloadBtn.style.display = "inline-block";
          }
        };

        for (const code of langs) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "debug-btn";
          b.dataset.debugLang = code;
          b.textContent = code;
          b.addEventListener("click", () => applyLang(code));
          langBtnRow.appendChild(b);
          langButtons.push(b);
        }

        langSec.appendChild(langBtnRow);
        const langFeedbackRow = document.createElement("div");
        langFeedbackRow.className = "debug-row";
        langFeedbackRow.appendChild(langStatus);
        langFeedbackRow.appendChild(langReloadBtn);
        langSec.appendChild(langFeedbackRow);

        body.appendChild(langSec);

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

        // D5. 情報オーバーレイ（左下固定）
        const overlay = document.createElement("div");
        overlay.id = "debug-info-overlay";
        overlay.className = "debug-info-overlay";
        overlay.setAttribute("aria-hidden", "true");

        const lineCoord = document.createElement("div");
        lineCoord.className = "debug-overlay-line";
        lineCoord.id = "debug-ov-coord";

        const lineNearest = document.createElement("div");
        lineNearest.className = "debug-overlay-line";
        lineNearest.id = "debug-ov-nearest";

        const lineUser = document.createElement("div");
        lineUser.className = "debug-overlay-line";
        lineUser.id = "debug-ov-user";

        const lineSw = document.createElement("div");
        lineSw.className = "debug-overlay-line";
        lineSw.id = "debug-ov-sw";

        overlay.appendChild(lineCoord);
        overlay.appendChild(lineNearest);
        overlay.appendChild(lineUser);
        overlay.appendChild(lineSw);
        document.body.appendChild(overlay);

        lineUser.textContent = currentUser
          ? `USR: ${currentUser.name || "-"} <${currentUser.email || "-"}>`
          : "USR: 未ログイン";

        const refreshSwOverlay = async () => {
          try {
            let swLabel = "非対応";
            if ("serviceWorker" in navigator) {
              const reg = await navigator.serviceWorker.getRegistration();
              swLabel = reg ? "登録あり" : "登録なし";
            }
            let cacheLabel = "none";
            if ("caches" in window) {
              const keys = await caches.keys();
              cacheLabel = keys.length > 0 ? keys.join(",") : "none";
            }
            lineSw.textContent = `SW: ${swLabel} | Cache: ${cacheLabel}`;
          } catch (_) {
            lineSw.textContent = "SW: 取得失敗";
          }
        };
        refreshSwOverlay();
        refreshHooks.add(refreshSwOverlay);

        let latestPos = null;
        let latestIsMock = false;
        let loadedSpotsCache = [];

        const renderCoordOverlay = () => {
          if (!latestPos || !latestPos.coords) {
            const mock = getMockCoords();
            if (mock.enabled) {
              latestPos = buildMockPosition(mock.lat, mock.lng);
              latestIsMock = true;
            } else {
              lineCoord.textContent = isGeoErrorEnabled()
                ? "POS: ERR (位置エラー再現中)"
                : "POS: 取得待ち…";
              lineNearest.textContent = "NEAR: -";
              return;
            }
          }

          const { latitude, longitude, accuracy } = latestPos.coords;
          const accText = Number.isFinite(accuracy) ? ` ±${Math.round(accuracy)}m` : "";
          lineCoord.innerHTML = "";
          const badge = document.createElement("span");
          badge.className = latestIsMock ? "debug-overlay-mock" : "debug-overlay-gps";
          badge.textContent = latestIsMock ? "MOCK" : "GPS";
          lineCoord.appendChild(badge);
          lineCoord.appendChild(
            document.createTextNode(` ${latitude.toFixed(6)}, ${longitude.toFixed(6)}${accText}`)
          );

          if (loadedSpotsCache.length > 0) {
            let nearest = null;
            let bestDist = Infinity;
            for (const sp of loadedSpotsCache) {
              const d = calculateDistanceMeters(latitude, longitude, sp.lat, sp.lng);
              if (d < bestDist) {
                bestDist = d;
                nearest = sp;
              }
            }
            if (nearest) {
              lineNearest.textContent = `NEAR: #${nearest.id} ${nearest.name} (${Math.round(bestDist)}m)`;
            }
          } else {
            lineNearest.textContent = "NEAR: 読込中…";
          }
        };

        coordListeners.add((pos, isMock) => {
          latestPos = pos;
          latestIsMock = isMock;
          renderCoordOverlay();
        });

        loadUnifiedSpots().then((spots) => {
          loadedSpotsCache = spots;
          renderCoordOverlay();
        });

        renderCoordOverlay();
        if (navigator.geolocation && typeof navigator.geolocation.watchPosition === "function") {
          navigator.geolocation.watchPosition(
            (pos) => {
              latestPos = pos;
              latestIsMock = getMockCoords().enabled;
              renderCoordOverlay();
            },
            () => {
              renderCoordOverlay();
            },
            { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
          );
        }
      });
    };

    // G2. 管理アカウントガード（サーバー側 retarn.php で本人確認）
    // 認証チェックが時間内に終わらない場合は、保留中の位置情報呼び出しをネイティブ実装へ流す
    const geoAuthTimer = setTimeout(() => {
      if (authState !== "pending") return;
      authState = "denied";
      flushPendingGeoOpsToNative();
      console.warn("Debug auth check timed out: pending geolocation calls released to native implementation.");
    }, GEO_AUTH_TIMEOUT_MS);

    fetch("/api/retarn.php", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        clearTimeout(geoAuthTimer);
        const email = (data?.user?.email || "").trim().toLowerCase();
        if (data?.isLinked === true && email === ADMIN_EMAIL) {
          authState = "admin";
          flushPendingGeoOpsAsAdmin();
          initAdminDebugUI(data.user);
        } else {
          authState = "denied";
          flushPendingGeoOpsToNative();
        }
      })
      .catch((err) => {
        clearTimeout(geoAuthTimer);
        authState = "denied";
        flushPendingGeoOpsToNative();
        console.warn("Debug auth check skipped:", err);
      });
  } catch (err) {
    console.warn("Debug initialization failed:", err);
  }
})();
