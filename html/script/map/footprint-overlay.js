// 足跡表示（Web版メイン地図）
// アプリ版と同じく、ヘッダーの「足跡」トグルで期間パネルと
// 訪問セル・訪問済みスポットピンを地図に重ねる。
// 記録ON/OFFはマイページ側のスイッチが担当し、ここは表示だけを切り替える。
(function () {
  "use strict";

  var headerControls = document.getElementById("top-header-controls");
  var mapElement = document.getElementById("map");
  if (!headerControls || !mapElement || document.getElementById("footprint-toggle-btn")) {
    return;
  }

  var GEOHASH_BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

  var state = {
    visible: false,
    period: { kind: "preset", preset: "all" },
    cells: [],
    badges: new Map(),
    loaded: false,
    loading: false,
    loggedIn: null,
    loadError: false,
    selectedSpotId: null,
    layerGroup: null,
    spotsRetryTimer: null,
    refreshTimer: null
  };

  // ------------------------------------------------------------
  // 日付ヘルパー
  // ------------------------------------------------------------
  function dateKey(date) {
    return date.getFullYear() + "-" +
      String(date.getMonth() + 1).padStart(2, "0") + "-" +
      String(date.getDate()).padStart(2, "0");
  }

  function parseDateKey(key) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
    if (!match) return null;
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return dateKey(date) === key ? date : null;
  }

  function parseVisitDate(raw) {
    var match = /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/.exec(String(raw || "").trim());
    if (!match) return null;
    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.getFullYear() === Number(match[1]) &&
      date.getMonth() === Number(match[2]) - 1 &&
      date.getDate() === Number(match[3]) ? date : null;
  }

  function addDays(date, days) {
    var next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    next.setDate(next.getDate() + days);
    return next;
  }

  function todayStart() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function earliestDate() {
    var floor = todayStart();
    floor.setFullYear(floor.getFullYear() - 1);
    return floor;
  }

  function resolveRange() {
    var today = todayStart();
    if (state.period.kind === "custom") {
      return {
        startKey: state.period.startKey,
        endKey: state.period.endKey,
        isAll: false
      };
    }
    if (state.period.preset === "all") {
      return {
        startKey: dateKey(earliestDate()),
        endKey: dateKey(today),
        isAll: true
      };
    }
    var start = new Date(today);
    if (state.period.preset === "week") {
      start = addDays(start, -((start.getDay() + 6) % 7));
    } else if (state.period.preset === "month") {
      start.setDate(1);
    }
    return { startKey: dateKey(start), endKey: dateKey(today), isAll: false };
  }

  // ------------------------------------------------------------
  // geohash ヘルパー（アプリ版・専用ページと同じ精度7）
  // ------------------------------------------------------------
  function encodeGeohash(lat, lng, precision) {
    var latRange = [-90, 90];
    var lngRange = [-180, 180];
    var hash = "";
    var bits = 0;
    var ch = 0;
    var even = true;
    while (hash.length < precision) {
      var range = even ? lngRange : latRange;
      var value = even ? lng : lat;
      var mid = (range[0] + range[1]) / 2;
      if (value >= mid) {
        ch = (ch << 1) + 1;
        range[0] = mid;
      } else {
        ch = ch << 1;
        range[1] = mid;
      }
      even = !even;
      bits += 1;
      if (bits === 5) {
        hash += GEOHASH_BASE32[ch];
        bits = 0;
        ch = 0;
      }
    }
    return hash;
  }

  function decodeGeohashBounds(cell) {
    var latRange = [-90, 90];
    var lngRange = [-180, 180];
    var even = true;
    var normalized = String(cell || "").trim().toLowerCase();
    if (!normalized) return null;
    for (var i = 0; i < normalized.length; i += 1) {
      var value = GEOHASH_BASE32.indexOf(normalized[i]);
      if (value < 0) return null;
      for (var bit = 4; bit >= 0; bit -= 1) {
        var range = even ? lngRange : latRange;
        var mid = (range[0] + range[1]) / 2;
        if ((value >> bit) & 1) {
          range[0] = mid;
        } else {
          range[1] = mid;
        }
        even = !even;
      }
    }
    return {
      minLat: latRange[0],
      maxLat: latRange[1],
      minLng: lngRange[0],
      maxLng: lngRange[1]
    };
  }

  // ------------------------------------------------------------
  // ボタンとパネル
  // 言語選択の横に「足跡」ボタンを置く
  // ------------------------------------------------------------
  var toggleButton = document.createElement("button");
  toggleButton.id = "footprint-toggle-btn";
  toggleButton.type = "button";
  toggleButton.className = "footprint-toggle-btn";
  toggleButton.textContent = "足跡";
  toggleButton.title = "足跡の表示／非表示";
  toggleButton.setAttribute("aria-pressed", "false");

  var languageBox = headerControls.querySelector(".map-language");
  if (languageBox && languageBox.parentElement === headerControls) {
    languageBox.insertAdjacentElement("afterend", toggleButton);
  } else {
    headerControls.insertBefore(toggleButton, headerControls.firstChild);
  }

  var panel = document.createElement("div");
  panel.id = "footprint-panel";
  panel.className = "footprint-panel";
  panel.hidden = true;
  panel.innerHTML =
    '<div class="footprint-panel-row footprint-presets" role="group" aria-label="足跡の期間">' +
      '<button type="button" data-preset="today">今日</button>' +
      '<button type="button" data-preset="week">今週</button>' +
      '<button type="button" data-preset="month">今月</button>' +
      '<button type="button" data-preset="all">全期間</button>' +
    "</div>" +
    '<div class="footprint-panel-row">' +
      '<span class="footprint-date-label">開始日</span>' +
      '<button type="button" class="footprint-step" data-step-start="-1" aria-label="開始日を1日戻す">‹</button>' +
      '<span class="footprint-date" id="footprint-start-date"></span>' +
      '<button type="button" class="footprint-step" data-step-start="1" aria-label="開始日を1日進める">›</button>' +
    "</div>" +
    '<div class="footprint-panel-row">' +
      '<span class="footprint-date-label">終了日</span>' +
      '<button type="button" class="footprint-step" data-step-end="-1" aria-label="終了日を1日戻す">‹</button>' +
      '<span class="footprint-date" id="footprint-end-date"></span>' +
      '<button type="button" class="footprint-step" data-step-end="1" aria-label="終了日を1日進める">›</button>' +
    "</div>" +
    '<div class="footprint-status" id="footprint-status" role="status" aria-live="polite"></div>' +
    '<div class="footprint-selected" id="footprint-selected" hidden>' +
      '<div class="footprint-selected-text">' +
        '<div class="footprint-selected-name" id="footprint-selected-name"></div>' +
        '<div class="footprint-selected-date" id="footprint-selected-date"></div>' +
      "</div>" +
      '<button type="button" class="footprint-selected-close" id="footprint-selected-close" aria-label="閉じる">×</button>' +
    "</div>";

  var mapSection = mapElement.parentElement;
  if (mapSection) {
    mapSection.appendChild(panel);
  }

  var statusEl = panel.querySelector("#footprint-status");
  var startDateEl = panel.querySelector("#footprint-start-date");
  var endDateEl = panel.querySelector("#footprint-end-date");
  var selectedEl = panel.querySelector("#footprint-selected");
  var selectedNameEl = panel.querySelector("#footprint-selected-name");
  var selectedDateEl = panel.querySelector("#footprint-selected-date");

  // ------------------------------------------------------------
  // データ取得
  // ------------------------------------------------------------
  function loadData() {
    if (state.loading) return Promise.resolve();
    state.loading = true;
    state.loadError = false;
    renderPanel();

    return Promise.all([
      fetch("api/footprint_summary.php", { credentials: "include", cache: "no-store" })
        .then(function (res) { return res.json(); }),
      fetch("api/get_user_badges.php", { credentials: "include", cache: "no-store" })
        .then(function (res) { return res.json(); })
    ]).then(function (results) {
      var summary = results[0] || {};
      var badgeData = results[1] || {};
      state.loggedIn = summary.logged_in === true || badgeData.logged_in === true;
      state.cells = Array.isArray(summary.cells) ? summary.cells : [];
      state.badges = new Map();
      (Array.isArray(badgeData.badges) ? badgeData.badges : []).forEach(function (badge) {
        var spotId = Number(badge.spot_id);
        if (spotId > 0) {
          state.badges.set(spotId, badge.earned_date || "");
        }
      });
      state.loaded = true;
    }).catch(function (error) {
      console.warn("足跡データの取得に失敗しました:", error);
      state.loadError = true;
      state.loaded = true;
    }).then(function () {
      state.loading = false;
      render();
    });
  }

  function currentSpots() {
    var spots = [];
    try {
      if (typeof allSpots !== "undefined" && Array.isArray(allSpots)) {
        spots = allSpots;
      }
    } catch (error) {
      spots = [];
    }
    if (!spots.length) {
      try {
        if (typeof spotMarkerEntries !== "undefined" && Array.isArray(spotMarkerEntries)) {
          spots = spotMarkerEntries.map(function (entry) { return entry.spot; });
        }
      } catch (error) {
        spots = [];
      }
    }
    var seen = new Set();
    return spots.filter(function (spot) {
      var spotId = Number(spot && spot.spot_id);
      if (!spotId || seen.has(spotId)) return false;
      seen.add(spotId);
      return Number.isFinite(Number(spot.latitude)) &&
        Number.isFinite(Number(spot.longitude));
    });
  }

  function filteredCells(range) {
    return state.cells.filter(function (cell) {
      if (!cell || !cell.cell) return false;
      if (range.isAll) return true;
      var first = String(cell.first_date || "");
      var last = String(cell.last_date || first);
      return first <= range.endKey && last >= range.startKey;
    });
  }

  function trailPoints(range) {
    var points = [];
    if (window.KankoreFootprint &&
        typeof window.KankoreFootprint.getTrail === "function") {
      points = window.KankoreFootprint.getTrail();
    }
    return points.filter(function (point) {
      if (!point || !Number.isFinite(Number(point.lat)) ||
          !Number.isFinite(Number(point.lng))) return false;
      if (range.isAll) return true;
      var key = dateKey(new Date(point.t));
      return key >= range.startKey && key <= range.endKey;
    });
  }

  function visitedItems(range) {
    var cellFirstDates = new Map();
    state.cells.forEach(function (cell) {
      if (cell && cell.cell) {
        cellFirstDates.set(String(cell.cell), cell.first_date || "");
      }
    });

    return currentSpots()
      .filter(function (spot) { return state.badges.has(Number(spot.spot_id)); })
      .map(function (spot) {
        var lat = Number(spot.latitude);
        var lng = Number(spot.longitude);
        var visitDate = parseVisitDate(state.badges.get(Number(spot.spot_id))) ||
          parseVisitDate(cellFirstDates.get(encodeGeohash(lat, lng, 7)));
        return { spot: spot, lat: lat, lng: lng, visitDate: visitDate };
      })
      .filter(function (item) {
        if (!item.visitDate) return range.isAll;
        var key = dateKey(item.visitDate);
        return range.isAll || (key >= range.startKey && key <= range.endKey);
      });
  }

  // ------------------------------------------------------------
  // 2D（Leaflet）描画
  // ------------------------------------------------------------
  function clear2D() {
    if (state.layerGroup) {
      state.layerGroup.clearLayers();
      if (typeof map !== "undefined" && map.hasLayer(state.layerGroup)) {
        map.removeLayer(state.layerGroup);
      }
      state.layerGroup = null;
    }
  }

  function render2D(cells, items, trail) {
    clear2D();
    if (!state.visible || typeof L === "undefined" || typeof map === "undefined") return;

    var group = L.layerGroup();
    cells.forEach(function (cell) {
      var bounds = decodeGeohashBounds(cell.cell);
      if (!bounds) return;
      L.circle(
        [(bounds.minLat + bounds.maxLat) / 2, (bounds.minLng + bounds.maxLng) / 2],
        {
          radius: (bounds.maxLat - bounds.minLat) * 111320 / 2,
          color: "#15803d",
          weight: 1,
          fillColor: "#22c55e",
          fillOpacity: 0.18,
          interactive: false
        }
      ).addTo(group);
    });

    (trail || []).forEach(function (point) {
      L.circle([Number(point.lat), Number(point.lng)], {
        radius: 18,
        color: "#15803d",
        weight: 0,
        fillColor: "#16a34a",
        fillOpacity: 0.55,
        interactive: false
      }).addTo(group);
    });

    items.forEach(function (item) {
      var selected = Number(item.spot.spot_id) === state.selectedSpotId;
      var icon = L.divIcon({
        className: "footprint-visited-pin" + (selected ? " is-selected" : ""),
        html: "<span>✓</span>",
        iconSize: selected ? [32, 32] : [26, 26],
        iconAnchor: selected ? [16, 16] : [13, 13]
      });
      L.marker([item.lat, item.lng], { icon: icon, keyboard: true })
        .on("click", function () { selectItem(item); })
        .addTo(group);
    });

    state.layerGroup = group.addTo(map);
  }

  // ------------------------------------------------------------
  // 3D（MapLibre）描画
  // ------------------------------------------------------------
  var footprint3DClickMaps = typeof WeakSet !== "undefined" ? new WeakSet() : null;
  var last3DItems = [];

  function cellsGeoJson(cells) {
    return {
      type: "FeatureCollection",
      features: cells.map(function (cell) {
        var b = decodeGeohashBounds(cell.cell);
        if (!b) return null;
        var centerLat = (b.minLat + b.maxLat) / 2;
        var centerLng = (b.minLng + b.maxLng) / 2;
        var radiusM = (b.maxLat - b.minLat) * 111320 / 2;
        var ring = [];
        for (var i = 0; i <= 32; i++) {
          var angle = (i / 32) * Math.PI * 2;
          var dLat = (radiusM * Math.cos(angle)) / 111320;
          var dLng = (radiusM * Math.sin(angle)) /
            (111320 * Math.cos(centerLat * Math.PI / 180));
          ring.push([centerLng + dLng, centerLat + dLat]);
        }
        return {
          type: "Feature",
          properties: {},
          geometry: { type: "Polygon", coordinates: [ring] }
        };
      }).filter(Boolean)
    };
  }

  function visitedGeoJson(items) {
    return {
      type: "FeatureCollection",
      features: items.map(function (item) {
        return {
          type: "Feature",
          properties: {
            spot_id: Number(item.spot.spot_id),
            is_selected: Number(item.spot.spot_id) === state.selectedSpotId
          },
          geometry: { type: "Point", coordinates: [item.lng, item.lat] }
        };
      })
    };
  }

  function trailGeoJson(trail) {
    return {
      type: "FeatureCollection",
      features: (trail || []).map(function (point) {
        return {
          type: "Feature",
          properties: {},
          geometry: {
            type: "Point",
            coordinates: [Number(point.lng), Number(point.lat)]
          }
        };
      })
    };
  }

  function remove3DLayers(map3D) {
    ["footprint-visited-circle", "footprint-trail-circle",
     "footprint-cells-line", "footprint-cells-fill"]
      .forEach(function (layerId) {
        if (map3D.getLayer(layerId)) map3D.removeLayer(layerId);
      });
    ["footprint-visited", "footprint-trail", "footprint-cells"].forEach(function (sourceId) {
      if (map3D.getSource(sourceId)) map3D.removeSource(sourceId);
    });
  }

  function sync3D() {
    var map3D = window.__kuroMap3D &&
      typeof window.__kuroMap3D.getMap === "function"
      ? window.__kuroMap3D.getMap()
      : null;
    if (!map3D) return;

    if (!state.visible) {
      if (typeof map3D.isStyleLoaded === "function" && map3D.isStyleLoaded()) {
        remove3DLayers(map3D);
      }
      return;
    }

    if (typeof map3D.isStyleLoaded === "function" && !map3D.isStyleLoaded()) {
      map3D.once("load", sync3D);
      return;
    }

    var range = resolveRange();
    var cells = filteredCells(range);
    var items = visitedItems(range);
    last3DItems = items;

    var cellData = cellsGeoJson(cells);
    var visitedData = visitedGeoJson(items);

    if (map3D.getSource("footprint-cells")) {
      map3D.getSource("footprint-cells").setData(cellData);
    } else {
      map3D.addSource("footprint-cells", { type: "geojson", data: cellData });
      map3D.addLayer({
        id: "footprint-cells-fill",
        type: "fill",
        source: "footprint-cells",
        paint: { "fill-color": "#22c55e", "fill-opacity": 0.18 }
      });
      map3D.addLayer({
        id: "footprint-cells-line",
        type: "line",
        source: "footprint-cells",
        paint: { "line-color": "#15803d", "line-width": 1 }
      });
    }

    var trailData = trailGeoJson(trailPoints(range));
    if (map3D.getSource("footprint-trail")) {
      map3D.getSource("footprint-trail").setData(trailData);
    } else {
      map3D.addSource("footprint-trail", { type: "geojson", data: trailData });
      map3D.addLayer({
        id: "footprint-trail-circle",
        type: "circle",
        source: "footprint-trail",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 3, 16, 7, 18, 16],
          "circle-color": "#16a34a",
          "circle-opacity": 0.55
        }
      });
    }

    if (map3D.getSource("footprint-visited")) {
      map3D.getSource("footprint-visited").setData(visitedData);
    } else {
      map3D.addSource("footprint-visited", { type: "geojson", data: visitedData });
      map3D.addLayer({
        id: "footprint-visited-circle",
        type: "circle",
        source: "footprint-visited",
        paint: {
          "circle-radius": ["case", ["get", "is_selected"], 15, 13],
          "circle-color": "#15803d",
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#ffffff"
        }
      });
    }

    if (footprint3DClickMaps && !footprint3DClickMaps.has(map3D)) {
      footprint3DClickMaps.add(map3D);
      map3D.on("click", "footprint-visited-circle", function (event) {
        var feature = event.features && event.features[0];
        var spotId = Number(feature && feature.properties && feature.properties.spot_id);
        var item = last3DItems.find(function (candidate) {
          return Number(candidate.spot.spot_id) === spotId;
        });
        if (item) selectItem(item);
      });
    }
  }
  window.__kankoreFootprintSync3D = sync3D;

  // ------------------------------------------------------------
  // パネル表示
  // ------------------------------------------------------------
  function formatVisitDate(date) {
    if (!date) return "訪問日不明";
    return date.getFullYear() + "年" + (date.getMonth() + 1) + "月" +
      date.getDate() + "日に訪問";
  }

  function renderPanel(cells, items, trail) {
    var range = resolveRange();
    startDateEl.textContent = range.startKey.replace(/-/g, "/");
    endDateEl.textContent = range.endKey.replace(/-/g, "/");

    panel.querySelectorAll("[data-preset]").forEach(function (button) {
      var active = state.period.kind === "preset" &&
        state.period.preset === button.dataset.preset;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });

    var earliestKey = dateKey(earliestDate());
    var todayKey = dateKey(todayStart());
    panel.querySelectorAll("[data-step-start]").forEach(function (button) {
      var next = dateKey(addDays(parseDateKey(range.startKey), Number(button.dataset.stepStart)));
      button.disabled = next < earliestKey || next > range.endKey;
    });
    panel.querySelectorAll("[data-step-end]").forEach(function (button) {
      var next = dateKey(addDays(parseDateKey(range.endKey), Number(button.dataset.stepEnd)));
      button.disabled = next < range.startKey || next > todayKey;
    });

    if (state.loading) {
      statusEl.textContent = "足跡を読み込み中...";
    } else if (state.loadError) {
      statusEl.textContent = "足跡を読み込めませんでした。";
    } else if (state.loaded && cells && items) {
      if (!cells.length && !items.length && !(trail && trail.length)) {
        statusEl.textContent = "";
        var message = document.createElement("span");
        message.textContent = "この期間の足跡はありません。";
        statusEl.appendChild(message);
        var guide = document.createElement("span");
        if (state.loggedIn === false) {
          guide.textContent = "ログインすると、記録した足跡が表示されます。";
        } else if (window.KankoreFootprint &&
            typeof window.KankoreFootprint.isEnabled === "function" &&
            !window.KankoreFootprint.isEnabled()) {
          guide.textContent = "マイページで記録をONにして歩くと、ここに表示されます。";
        } else {
          guide.textContent = "記録ONのまま少し歩くと、通った道筋に丸が表示されます。";
        }
        statusEl.appendChild(document.createElement("br"));
        statusEl.appendChild(guide);
        if (state.loggedIn !== false && window.KankoreFootprint &&
            typeof window.KankoreFootprint.isEnabled === "function" &&
            !window.KankoreFootprint.isEnabled()) {
          var link = document.createElement("a");
          link.href = "mypage.html";
          link.textContent = "マイページで記録をONにする";
          statusEl.appendChild(document.createElement("br"));
          statusEl.appendChild(link);
        }
      } else {
        statusEl.textContent = "訪問エリア " + cells.length + "か所・道筋 " +
          (trail ? trail.length : 0) + "点・訪問スポット " + items.length + "件";
      }
    }
  }

  function renderSelected(items) {
    var item = items.find(function (candidate) {
      return Number(candidate.spot.spot_id) === state.selectedSpotId;
    });
    if (!item) {
      selectedEl.hidden = true;
      return;
    }
    selectedNameEl.textContent = "✓ " + (item.spot.name || "訪問スポット");
    selectedDateEl.textContent = formatVisitDate(item.visitDate);
    selectedEl.hidden = false;
  }

  function render() {
    toggleButton.classList.toggle("is-active", state.visible);
    toggleButton.setAttribute("aria-pressed", state.visible ? "true" : "false");
    panel.hidden = !state.visible;

    if (!state.visible) {
      clear2D();
      sync3D();
      return;
    }

    var range = resolveRange();
    var cells = filteredCells(range);
    var items = visitedItems(range);
    var trail = trailPoints(range);
    renderPanel(cells, items, trail);
    renderSelected(items);
    render2D(cells, items, trail);
    sync3D();
    scheduleSpotsRetry(items);
  }

  function scheduleSpotsRetry(items) {
    if (state.spotsRetryTimer) {
      clearTimeout(state.spotsRetryTimer);
      state.spotsRetryTimer = null;
    }
    // スポット一覧の取得が終わる前にONにされた場合は、届いたら描き直す
    if (state.visible && state.loaded && state.badges.size > 0 &&
        currentSpots().length === 0) {
      state.spotsRetryTimer = setTimeout(render, 1000);
    }
  }

  function selectItem(item) {
    state.selectedSpotId = Number(item.spot.spot_id);
    render();
  }

  // ------------------------------------------------------------
  // 操作
  // ------------------------------------------------------------
  toggleButton.addEventListener("click", function () {
    state.visible = !state.visible;
    if (!state.visible) {
      state.selectedSpotId = null;
    }
    render();
    if (state.visible && !state.loaded) {
      loadData();
    }
  });

  panel.querySelectorAll("[data-preset]").forEach(function (button) {
    button.addEventListener("click", function () {
      state.period = { kind: "preset", preset: button.dataset.preset };
      state.selectedSpotId = null;
      render();
    });
  });

  function stepDate(which, delta) {
    var range = resolveRange();
    var startKey = range.startKey;
    var endKey = range.endKey;
    if (which === "start") {
      startKey = dateKey(addDays(parseDateKey(startKey), delta));
    } else {
      endKey = dateKey(addDays(parseDateKey(endKey), delta));
    }
    var earliestKey = dateKey(earliestDate());
    var todayKey = dateKey(todayStart());
    if (startKey < earliestKey || endKey > todayKey || startKey > endKey) return;
    state.period = { kind: "custom", startKey: startKey, endKey: endKey };
    state.selectedSpotId = null;
    render();
  }

  panel.querySelectorAll("[data-step-start]").forEach(function (button) {
    button.addEventListener("click", function () {
      stepDate("start", Number(button.dataset.stepStart));
    });
  });
  panel.querySelectorAll("[data-step-end]").forEach(function (button) {
    button.addEventListener("click", function () {
      stepDate("end", Number(button.dataset.stepEnd));
    });
  });

  panel.querySelector("#footprint-selected-close")
    .addEventListener("click", function () {
      state.selectedSpotId = null;
      render();
    });

  // 記録中に新しいセルが増えたら、表示中だけ少し待って読み直す
  document.addEventListener("kankore-footprint-updated", function () {
    if (!state.visible || state.refreshTimer) return;
    state.refreshTimer = setTimeout(function () {
      state.refreshTimer = null;
      if (state.visible) loadData();
    }, 5000);
  });

  render();
})();
