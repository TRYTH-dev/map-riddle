// =====================================
    // 0. 画面レイアウト位置・サイズ調整機能
    // =====================================
    const appShell = document.getElementById("app-shell");
    const layoutToggleBtn = document.getElementById("layout-toggle-btn");
    const layoutDrawer = document.getElementById("layout-drawer");
    const layoutResetBtn = document.getElementById("layout-reset-btn");

    const rangeX = document.getElementById("range-x");
    const rangeY = document.getElementById("range-y");
    const rangeScale = document.getElementById("range-scale");
    const valX = document.getElementById("val-x");
    const valY = document.getElementById("val-y");
    const valScale = document.getElementById("val-scale");

    const defaultPrefs = {
      frame: "full",
      pos: "top",
      x: 12,
      y: 14,
      scale: 100
    };

    let layoutPrefs = { ...defaultPrefs, ...JSON.parse(localStorage.getItem("mapLayoutPrefs") || "{}") };

    function applyLayoutPrefs() {
      document.documentElement.style.setProperty("--ui-inset-x", `${layoutPrefs.x}px`);
      document.documentElement.style.setProperty("--ui-inset-y", `${layoutPrefs.y}px`);
      document.documentElement.style.setProperty("--ui-scale", layoutPrefs.scale / 100);

      rangeX.value = layoutPrefs.x;
      rangeY.value = layoutPrefs.y;
      rangeScale.value = layoutPrefs.scale;
      valX.textContent = `${layoutPrefs.x}px`;
      valY.textContent = `${layoutPrefs.y}px`;
      valScale.textContent = `${layoutPrefs.scale}%`;

      appShell.classList.toggle("mode-mobile-frame", layoutPrefs.frame === "mobile");
      appShell.classList.toggle("search-bottom", layoutPrefs.pos === "bottom");

      document.querySelectorAll(".frame-opt").forEach(btn => {
        const active = btn.dataset.frame === layoutPrefs.frame;
        btn.className = active
          ? "frame-opt py-1 rounded-md bg-white shadow-sm font-semibold"
          : "frame-opt py-1 rounded-md text-slate-600";
      });

      document.querySelectorAll(".pos-opt").forEach(btn => {
        const active = btn.dataset.pos === layoutPrefs.pos;
        btn.className = active
          ? "pos-opt py-1 rounded-md bg-white shadow-sm font-semibold"
          : "pos-opt py-1 rounded-md text-slate-600";
      });

      localStorage.setItem("mapLayoutPrefs", JSON.stringify(layoutPrefs));
      if (typeof map !== "undefined") {
        setTimeout(() => map.invalidateSize(), 260);
      }
    }

    layoutToggleBtn.addEventListener("click", () => {
      layoutDrawer.classList.toggle("open");
    });

    document.querySelectorAll(".frame-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        layoutPrefs.frame = btn.dataset.frame;
        applyLayoutPrefs();
      });
    });

    document.querySelectorAll(".pos-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        layoutPrefs.pos = btn.dataset.pos;
        applyLayoutPrefs();
      });
    });

    rangeX.addEventListener("input", (e) => {
      layoutPrefs.x = Number(e.target.value);
      applyLayoutPrefs();
    });

    rangeY.addEventListener("input", (e) => {
      layoutPrefs.y = Number(e.target.value);
      applyLayoutPrefs();
    });

    rangeScale.addEventListener("input", (e) => {
      layoutPrefs.scale = Number(e.target.value);
      applyLayoutPrefs();
    });

    layoutResetBtn.addEventListener("click", () => {
      layoutPrefs = { ...defaultPrefs };
      applyLayoutPrefs();
    });

    // =====================================
    // 0-2. 管理者（tryth.dev@gmail.com）専用：50m当たり判定 ON/OFF
    // =====================================
    let isRadius50mEnabled = true;

    async function initAdminRadiusToggle() {
      const controlBox = document.getElementById("admin-radius-control");
      const checkbox = document.getElementById("toggle-radius-50m");
      const statusText = document.getElementById("radius-mode-status");
      if (!controlBox || !checkbox) return;

      function updateRadiusStatusLabel(enabled) {
        if (!statusText) return;
        statusText.textContent = enabled ? "ON（50m以内のみ）" : "OFF（当たり判定なし）";
        statusText.className = enabled
          ? "text-[11px] text-blue-600 font-semibold"
          : "text-[11px] text-amber-600 font-semibold";
      }

      function syncRadiusCircleVisibility(enabled) {
        if (!userRangeCircle) return;
        if (enabled) {
          if (!map.hasLayer(userRangeCircle)) {
            userRangeCircle.addTo(map);
          }
        } else {
          if (map.hasLayer(userRangeCircle)) {
            map.removeLayer(userRangeCircle);
          }
        }
      }

      try {
        const res = await fetch("/api/retarn.php", { credentials: "include" });
        const data = await res.json();

        const email = (data?.user?.email || "").trim().toLowerCase();
        if (data?.isLinked && email === "tryth.dev@gmail.com") {
          controlBox.style.display = "flex";

          const saved = localStorage.getItem("admin_radius_50m");
          const initialEnabled = saved === null ? true : saved === "true";
          checkbox.checked = initialEnabled;
          isRadius50mEnabled = initialEnabled;
          updateRadiusStatusLabel(initialEnabled);
          syncRadiusCircleVisibility(initialEnabled);
          refreshKobeSpotPopups(currentUserPos);
          loadPlaces();

          checkbox.addEventListener("change", () => {
            const enabled = checkbox.checked;
            isRadius50mEnabled = enabled;
            localStorage.setItem("admin_radius_50m", String(enabled));
            updateRadiusStatusLabel(enabled);
            syncRadiusCircleVisibility(enabled);

            // ピンのポップアップとAPIスポットを即時再描画
            refreshKobeSpotPopups(currentUserPos);
            loadPlaces();
          });
        } else {
          controlBox.style.display = "none";
          isRadius50mEnabled = true;
        }
      } catch (err) {
        console.error("ログインユーザー確認エラー:", err);
        controlBox.style.display = "none";
        isRadius50mEnabled = true;
      }
    }

    // =====================================
    // 1. 地図を初期化（神戸周辺）
    // =====================================
    const map = L.map("map", {
      zoomControl: false
    }).setView([34.7025, 135.1955], 15);

    applyLayoutPrefs();

    setTimeout(() => {
      map.invalidateSize();
    }, 300);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">' +
        'OpenStreetMap 貢献者</a>'
    }).addTo(map);

    L.control.zoom({
      zoomInTitle: "拡大",
      zoomOutTitle: "縮小",
      position: "bottomright"
    }).addTo(map);

    // =====================================
    // 距離判定用の共通ヘルパー
    // =====================================
    // クイズ挑戦を許可する半径（メートル）
    const DEFAULT_ALLOWED_RADIUS_M = 50;

    function getDistanceMeters(lat1, lng1, lat2, lng2) {
      return map.distance([lat1, lng1], [lat2, lng2]);
    }

    function buildSpotPopupElement({ spotId, name, lat, lng, allowedRadiusM = DEFAULT_ALLOWED_RADIUS_M, userPos }) {
      const popupContent = document.createElement("div");
      popupContent.className = "tourism-popup";

      const title = document.createElement("div");
      title.className = "tourism-title font-bold text-sm";
      title.textContent = name;
      popupContent.appendChild(title);

      const distBadge = document.createElement("div");
      distBadge.style.fontSize = "12px";
      distBadge.style.margin = "4px 0 8px";

      let distanceM = null;
      let isWithinRange = false;

      if (userPos && typeof userPos.lat === "number" && typeof userPos.lng === "number") {
        distanceM = getDistanceMeters(userPos.lat, userPos.lng, lat, lng);
        isWithinRange = distanceM <= allowedRadiusM;
      }

      // 当たり判定OFFのときは距離に関係なく挑戦許可
      const canChallenge = !isRadius50mEnabled || isWithinRange;

      if (!isRadius50mEnabled) {
        distBadge.style.color = "#d97706";
        distBadge.style.fontWeight = "bold";
        distBadge.textContent = distanceM !== null
          ? `当たり判定OFF中（現在地から ${distanceM.toFixed(1)}m）`
          : "当たり判定OFF中（どこからでも挑戦可能）";
      } else if (distanceM === null) {
        distBadge.style.color = "#64748b";
        distBadge.textContent = "現在地を取得中…（圏内で挑戦可能）";
      } else if (isWithinRange) {
        distBadge.style.color = "#15803d";
        distBadge.style.fontWeight = "bold";
        distBadge.textContent = `圏内OK！（現在地から ${distanceM.toFixed(1)}m）`;
      } else {
        distBadge.style.color = "#b91c1c";
        distBadge.textContent = `あと ${(distanceM - allowedRadiusM).toFixed(1)}m 近づこう（現在 ${distanceM.toFixed(1)}m）`;
      }
      popupContent.appendChild(distBadge);

      const quizButton = document.createElement("button");
      quizButton.type = "button";
      quizButton.style.width = "100%";
      quizButton.style.padding = "6px 10px";
      quizButton.style.borderRadius = "6px";
      quizButton.style.border = "none";
      quizButton.style.fontWeight = "bold";

      if (canChallenge) {
        quizButton.style.background = "#2563eb";
        quizButton.style.color = "#ffffff";
        quizButton.style.cursor = "pointer";
        quizButton.textContent = "クイズへ進む";

        quizButton.addEventListener("click", () => {

          // 50m判定ONのときのみ遷移直前にも再判定して不正遷移を防止
          if (isRadius50mEnabled) {
            const latestDistance = getDistanceMeters(userPos.lat, userPos.lng, lat, lng);
            if (latestDistance > allowedRadiusM) {
              alert(`ピンから離れています（現在 ${latestDistance.toFixed(1)}m / 許可 ${allowedRadiusM}m 以内）。`);
              return;
            }

          // 遷移直前にも再判定して不正遷移を防止
          const latestDistance = getDistanceMeters(userPos.lat, userPos.lng, lat, lng);
          if (latestDistance > allowedRadiusM) {
            alert(KobeLanguage.text(`ピンから離れています（現在 ${latestDistance.toFixed(1)}m / 許可 ${allowedRadiusM}m 以内）。`));
            return;

          }

          const qParams = new URLSearchParams({
            spot_id: spotId,
            name: name
          });
          if (userPos) {
            qParams.set("lat", userPos.lat);
            qParams.set("lng", userPos.lng);
          }
          location.href = `quiz.html?${qParams.toString()}`;
        });
      } else {
        quizButton.style.background = "#cbd5e1";
        quizButton.style.color = "#64748b";
        quizButton.style.cursor = "not-allowed";
        quizButton.textContent = `半径${allowedRadiusM}m以内で挑戦可能`;
        quizButton.disabled = true;
      }

      popupContent.appendChild(quizButton);
      return popupContent;
    }

    // =====================================
    // 1-2. 神戸の観光地にピンを表示
    // =====================================
    const kobeSpots = [
      { id: "01", name: "神戸ポートタワー", lat: 34.6826, lng: 135.1867, url: "quiz.html?spot_id=1" },
      { id: "02", name: "メリケンパーク", lat: 34.6820137, lng: 135.1884238, url: "quiz.html?spot_id=2" },
      { id: "03", name: "神戸ハーバーランド umie", lat: 34.6795, lng: 135.1825, url: "quiz.html?spot_id=3" },
      { id: "04", name: "南京町", lat: 34.6882, lng: 135.1890, url: "quiz.html?spot_id=4" },
      { id: "05", name: "神戸旧居留地", lat: 34.6872, lng: 135.1920, url: "quiz.html?spot_id=5" },
      { id: "06", name: "生田神社", lat: 34.6949, lng: 135.1907, url: "quiz.html?spot_id=6" },
      { id: "07", name: "風見鶏の館", lat: 34.7014, lng: 135.1895, url: "quiz.html?spot_id=7" },
      { id: "08", name: "神戸布引ハーブ園", lat: 34.71740, lng: 135.1912, url: "quiz.html?spot_id=8" },
      { id: "09", name: "神戸どうぶつ王国", lat: 34.6545, lng: 135.2223, url: "quiz.html?spot_id=9" },
      { id: "10", name: "摩耶山 掬星台", lat: 34.7339, lng: 135.2067, url: "quiz.html?spot_id=10" },
      { id: "11", name: "六甲ガーデンテラス", lat: 34.7634, lng: 135.2464, url: "quiz.html?spot_id=11" },
      { id: "12", name: "有馬温泉", lat: 34.7973, lng: 135.2478, url: "quiz.html?spot_id=12" },
      { id: "13", name: "神戸須磨シーワールド", lat: 34.6439, lng: 135.1282, url: "quiz.html?spot_id=13" },
      { id: "14", name: "王子動物園", lat: 34.71000, lng: 135.21444, url: "quiz.html?spot_id=14" },
      { id: "15", name: "灘浜サイエンススクエア", lat: 34.701983, lng: 135.236542, url: "quiz.html?spot_id=15" },
      { id: "16", name: "神戸海洋博物館", lat: 34.68278, lng: 135.18833, url: "quiz.html?spot_id=16" },
      { id: "17", name: "萌黄の館", lat: 34.700908, lng: 135.189228, url: "quiz.html?spot_id=17" },
      { id: "18", name: "ラインの館", lat: 34.701111, lng: 135.191183, url: "quiz.html?spot_id=18" },
      { id: "19", name: "うろこの家・展望ギャラリー", lat: 34.702944, lng: 135.190635, url: "quiz.html?spot_id=19" },
      { id: "20", name: "英国館", lat: 34.700727, lng: 135.191164, url: "quiz.html?spot_id=20" },
      { id: "21", name: "ベンの家", lat: 34.700935, lng: 135.191532, url: "quiz.html?spot_id=21" },
      { id: "22", name: "洋館長屋（仏蘭西館）", lat: 34.700850, lng: 135.191386, url: "quiz.html?spot_id=22" },
      { id: "23", name: "山手八番館", lat: 34.703030, lng: 135.191023, url: "quiz.html?spot_id=23" },
      { id: "24", name: "北野外国人倶楽部", lat: 34.703078, lng: 135.191351, url: "quiz.html?spot_id=24" },
      { id: "25", name: "坂の上の異人館", lat: 34.703078, lng: 135.191351, url: "quiz.html?spot_id=25" },
      { id: "26", name: "神戸トリックアート 不思議な領事館", lat: 34.700882, lng: 135.190862, url: "quiz.html?spot_id=26" },
      { id: "27", name: "神戸北野美術館", lat: 34.701279, lng: 135.191461, url: "quiz.html?spot_id=27" },
      { id: "28", name: "香りの家オランダ館", lat: 34.702143, lng: 135.190590, url: "quiz.html?spot_id=28" },
      { id: "29", name: "デンマーク館", lat: 34.702298, lng: 135.190489, url: "quiz.html?spot_id=29" },
      { id: "30", name: "ウィーン・オーストリアの家", lat: 34.702390, lng: 135.190761, url: "quiz.html?spot_id=30" },
      { id: "31", name: "KOTO no HAKO KOBE", lat: 34.704376, lng: 135.195169, url: "quiz.html?spot_id=31" },
      { id: "32", name: "アトア（átoa）", lat: 34.683174, lng: 135.193628, url: "quiz.html?spot_id=32" },
      { id: "33", name: "市章山", lat: 34.703278, lng: 135.180389, url: "quiz.html?spot_id=33" },
      { id: "34", name: "錨山", lat: 34.701826, lng: 135.179722, url: "quiz.html?spot_id=34" },
      { id: "35", name: "堂徳山", lat: 34.706198, lng: 135.182869, url: "quiz.html?spot_id=35" },
      { id: "36", name: "バンドー神戸青少年科学館", lat: 34.666111, lng: 135.218611, url: "quiz.html?spot_id=36" },
      { id: "37", name: "ハーバーランドmozaiku", lat: 34.678545, lng: 135.185016, url: "quiz.html?spot_id=37" },
      { id: "38", name: "ハーバーセンター", lat: 34.67833, lng: 135.18028, url: "quiz.html?spot_id=38" },
      { id: "39", name: "プロメナ神戸", lat: 34.679785, lng: 135.181007, url: "quiz.html?spot_id=39" },
    ];

    const kobeMarkers = L.layerGroup().addTo(map);
    const kobeMarkerEntries = [];

    function refreshKobeSpotPopups(userPos = null) {
      kobeMarkerEntries.forEach(({ spot, marker }) => {
        const popupEl = buildSpotPopupElement({
          spotId: spot.id,
          name: spot.name,
          lat: spot.lat,
          lng: spot.lng,
          allowedRadiusM: DEFAULT_ALLOWED_RADIUS_M,
          userPos
        });
        marker.setPopupContent(popupEl);
      });
    }

    kobeSpots.forEach((spot) => {
      const marker = L.marker([spot.lat, spot.lng]);
      const popupEl = buildSpotPopupElement({
        spotId: spot.id,
        name: spot.name,
        lat: spot.lat,
        lng: spot.lng,
        allowedRadiusM: DEFAULT_ALLOWED_RADIUS_M,
        userPos: null
      });
      marker.bindPopup(popupEl, {
        maxWidth: 400,
        closeButton: false,
        autoPan: true
      });
      marker.addTo(kobeMarkers);
      kobeMarkerEntries.push({ spot, marker });
    });

    // =====================================
    // 2. PHP API設定 & 現在地（GPS）追跡
    // =====================================
    const API_URL = "api/spots.php";
    const markers = L.layerGroup().addTo(map);
    let requestNumber = 0;

    const status = document.getElementById("status");
    const keyword = document.getElementById("keyword");
    const searchButton = document.getElementById("search-button");
    const locateButton = document.getElementById("locate-button");

    let currentUserPos = null;
    let userMarker = null;
    let userRangeCircle = null;
    let firstGpsFix = true;

    function updateUserLocation(lat, lng, centerMap = false) {
      currentUserPos = { lat, lng };

      if (!userMarker) {
        userMarker = L.circleMarker([lat, lng], {
          radius: 8,
          fillColor: "#2563eb",
          color: "#ffffff",
          weight: 2,
          opacity: 1,
          fillOpacity: 0.9
        }).addTo(map).bindPopup("あなたの現在地");

        userRangeCircle = L.circle([lat, lng], {
          radius: DEFAULT_ALLOWED_RADIUS_M,
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 0.15,
          weight: 1
        });
        if (isRadius50mEnabled) {
          userRangeCircle.addTo(map);
        }
      } else {
        userMarker.setLatLng([lat, lng]);
        userRangeCircle.setLatLng([lat, lng]);
        userRangeCircle.setRadius(DEFAULT_ALLOWED_RADIUS_M);
        if (isRadius50mEnabled && !map.hasLayer(userRangeCircle)) {
          userRangeCircle.addTo(map);
        } else if (!isRadius50mEnabled && map.hasLayer(userRangeCircle)) {
          map.removeLayer(userRangeCircle);
        }
      }

      refreshKobeSpotPopups(currentUserPos);

      if (firstGpsFix || centerMap) {
        map.setView([lat, lng], 18);
        firstGpsFix = false;
        loadPlaces();
      }
    }

    if ("geolocation" in navigator) {
      navigator.geolocation.watchPosition(
        (pos) => {
          updateUserLocation(pos.coords.latitude, pos.coords.longitude, false);
        },
        (err) => {
          console.warn("GPSエラー:", err);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 10000
        }
      );
    }

    locateButton.addEventListener("click", () => {
      if (!("geolocation" in navigator)) {
        status.textContent = "お使いのブラウザは位置情報に対応していません。";
        return;
      }

      locateButton.disabled = true;
      status.textContent = "現在地を取得しています…";

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          locateButton.disabled = false;
          updateUserLocation(pos.coords.latitude, pos.coords.longitude, true);
        },
        (err) => {
          locateButton.disabled = false;
          const messages = {
            1: "位置情報の利用が許可されていません。",
            2: "現在地を特定できませんでした。",
            3: "現在地の取得がタイムアウトしました。"
          };
          status.textContent = messages[err.code] || "現在地の取得に失敗しました。";
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 10000
        }
      );
    });

    // =====================================
    // 3. PHP APIから施設と距離範囲判定を取得
    // =====================================
    async function loadPlaces() {
      const thisRequest = ++requestNumber;
      const bounds = map.getBounds();

      const bbox = [
        bounds.getWest(),
        bounds.getSouth(),
        bounds.getEast(),
        bounds.getNorth()
      ].join(",");

      const params = new URLSearchParams({
        q: KobeLanguage.searchTerm(keyword.value.trim()),
        bbox: bbox
      });

      if (currentUserPos) {
        params.append("user_lat", currentUserPos.lat);
        params.append("user_lng", currentUserPos.lng);
      }

      status.textContent = "施設を検索しています…";
      searchButton.disabled = true;

      try {
        const response = await fetch(`${API_URL}?${params.toString()}`);
        if (!response.ok) throw new Error(`APIエラー: ${response.status}`);

        const data = await response.json();
        if (thisRequest !== requestNumber) return;

        markers.clearLayers();
        const spots = data.spots || [];

        for (const spot of spots) {
          const marker = L.marker([spot.latitude, spot.longitude]);

          // APIから返る距離・許容半径を優先しつつ、クライアント側でも現在地から計算
          const allowedRadiusM = Number(spot.allowed_radius_m) || DEFAULT_ALLOWED_RADIUS_M;
          let distanceM = spot.distance_m !== null && spot.distance_m !== undefined
            ? Number(spot.distance_m)
            : null;

          if (currentUserPos) {
            distanceM = getDistanceMeters(
              currentUserPos.lat,
              currentUserPos.lng,
              spot.latitude,
              spot.longitude
            );
          }

          const isWithinRange = distanceM !== null && distanceM <= allowedRadiusM;
          const canChallenge = !isRadius50mEnabled || isWithinRange;

          const popupContent = document.createElement("div");
          popupContent.className = "tourism-popup";

          const title = document.createElement("div");
          title.className = "tourism-title font-bold text-sm";
          title.textContent = spot.name;
          popupContent.appendChild(title);

          const distBadge = document.createElement("div");
          distBadge.style.fontSize = "12px";
          distBadge.style.margin = "4px 0 8px";

          if (!isRadius50mEnabled) {
            distBadge.style.color = "#d97706";
            distBadge.style.fontWeight = "bold";
            distBadge.textContent = distanceM !== null
              ? `当たり判定OFF中（現在地から ${distanceM.toFixed(1)}m）`
              : "当たり判定OFF中（どこからでも挑戦可能）";
          } else if (distanceM === null) {
            distBadge.style.color = "#64748b";
            distBadge.textContent = "現在地を取得中...";
          } else if (isWithinRange) {
            distBadge.style.color = "#15803d";
            distBadge.style.fontWeight = "bold";
            distBadge.textContent = `圏内OK！（現在地から ${distanceM.toFixed(1)}m）`;
          } else {
            distBadge.style.color = "#b91c1c";
            distBadge.textContent = `あと ${(distanceM - allowedRadiusM).toFixed(1)}m 近づこう（現在 ${distanceM.toFixed(1)}m）`;
          }
          popupContent.appendChild(distBadge);

          const quizButton = document.createElement("button");
          quizButton.type = "button";
          quizButton.style.width = "100%";
          quizButton.style.padding = "6px 10px";
          quizButton.style.borderRadius = "6px";
          quizButton.style.border = "none";
          quizButton.style.fontWeight = "bold";

          if (canChallenge) {
            quizButton.style.background = "#2563eb";
            quizButton.style.color = "#ffffff";
            quizButton.style.cursor = "pointer";
            quizButton.textContent = "クイズへ進む";

            quizButton.addEventListener("click", () => {

              if (isRadius50mEnabled) {
                if (!currentUserPos) return;
                const latestDist = getDistanceMeters(
                  currentUserPos.lat,
                  currentUserPos.lng,
                  spot.latitude,
                  spot.longitude
                );
                if (latestDist > allowedRadiusM) {
                  alert(`ピンから離れています（現在 ${latestDist.toFixed(1)}m / 許可 ${allowedRadiusM}m 以内）。`);
                  return;
                }
            if (!currentUserPos) return;
              const latestDist = getDistanceMeters(
                currentUserPos.lat,
                currentUserPos.lng,
                spot.latitude,
                spot.longitude
              );
              if (latestDist > allowedRadiusM) {
                alert(KobeLanguage.text(`ピンから離れています（現在 ${latestDist.toFixed(1)}m / 許可 ${allowedRadiusM}m 以内）。`));
                return;

              }

              const qParams = new URLSearchParams({
                spot_id: spot.spot_id,
                name: spot.name
              });
              if (currentUserPos) {
                qParams.set("lat", currentUserPos.lat);
                qParams.set("lng", currentUserPos.lng);
              }
              location.href = `quiz.html?${qParams.toString()}`;
            });
          } else {
            quizButton.style.background = "#cbd5e1";
            quizButton.style.color = "#64748b";
            quizButton.style.cursor = "not-allowed";
            quizButton.textContent = `半径${allowedRadiusM}m以内で挑戦可能`;
            quizButton.disabled = true;
          }
          popupContent.appendChild(quizButton);

          marker.bindPopup(popupContent, {
            maxWidth: 400,
            closeButton: false,
            autoPan: true
          });

          marker.addTo(markers);
        }

        status.textContent =
          spots.length > 0
            ? `${spots.length}件の施設を表示中`
            : "施設が見つかりません。キーワードを変えるか、地図を移動してください。";

      } catch (error) {
        if (thisRequest !== requestNumber) return;
        console.error(error);
        status.textContent = "施設を取得できませんでした。通信環境を確認してください。";
      } finally {
        if (thisRequest === requestNumber) {
          searchButton.disabled = false;
        }
      }
    }

    document.getElementById("search-form").addEventListener("submit", (event) => {
      event.preventDefault();
      loadPlaces();
    });

    let moveTimer;
    map.on("moveend", () => {
      clearTimeout(moveTimer);
      moveTimer = setTimeout(loadPlaces, 350);
    });

    loadPlaces();
    initAdminRadiusToggle();