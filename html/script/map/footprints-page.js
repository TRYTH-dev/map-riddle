(function () {
  "use strict";

  var map = L.map("footprint-map").setView([34.69, 135.19], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(map);
  map.zoomControl.setPosition("topright");

  var fog = L.geoJSON(null, { style: KankoreFog.leafletStyle, interactive: false }).addTo(map);
  var trailLayer = L.layerGroup().addTo(map);
  var pins = (L.markerClusterGroup ? L.markerClusterGroup({
    maxClusterRadius: 60,
    disableClusteringAtZoom: 16,
    spiderfyOnMaxZoom: true,
    showCoverageOnHover: false
  }) : L.layerGroup()).addTo(map);

  var state = {
    loadedOnce: false,
    period: { kind: "preset", preset: "all" },
    cells: [],
    fogCells: [],
    summary: {},
    badges: new Map(),
    spots: [],
    loading: false,
    loggedIn: null,
    loadError: false,
    selectedSpotId: null
  };

  var panel = document.getElementById("footprint-panel");
  var statusEl = panel.querySelector("#footprint-status");
  var startDateEl = panel.querySelector("#footprint-start-date");
  var endDateEl = panel.querySelector("#footprint-end-date");
  var selectedEl = panel.querySelector("#footprint-selected");
  var selectedNameEl = panel.querySelector("#footprint-selected-name");
  var selectedDateEl = panel.querySelector("#footprint-selected-date");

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

  function renderFog() {
    var cells = state.fogCells;
    var viewport = cells.length ? KankoreFog.viewportBounds(map) : null;
    fog.clearLayers().addData(KankoreFog.buildFogGeoJson(cells, viewport, [135.19, 34.69]));
  }
  map.on("moveend", KankoreFog.debounceViewport(renderFog));

  async function fetchData(url) {
    try {
      var response = await fetch(url, { credentials: "include", cache: "no-store" });
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  }

  var periodCache = new Map();
  var requestId = 0;
  async function loadData() {
    var id = ++requestId;
    periodCache.clear();
    state.loading = true;
    renderPanel();
    var [summary, badgeData, spotData, fogData] = await Promise.all([
      fetchData("api/footprint_summary.php"),
      fetchData("api/get_user_badges.php"),
      fetchData("api/spots.php?q="),
      KankoreFog.loadFogData().catch(() => ({ cells: [] }))
    ]);
    if (id !== requestId) return;
    state.loadError = !summary && !badgeData && !spotData;
    state.summary = summary || {};
    state.cells = Array.isArray(summary?.cells) ? summary.cells : [];
    state.fogCells = fogData.cells;
    state.loggedIn = summary?.logged_in === true || badgeData?.logged_in === true;
    state.spots = Array.isArray(spotData?.spots) ? spotData.spots : [];
    state.badges.clear();
    if (Array.isArray(badgeData?.badges)) {
      badgeData.badges.forEach(function (badge) {
        var spotId = Number(badge?.spot_id);
        if (spotId > 0) state.badges.set(spotId, badge.earned_date || "");
      });
    }
    state.loading = false;
    var firstLoad = !state.loadedOnce;
    state.loadedOnce = true;
    render(firstLoad);
    renderFog();
  }

  function currentSpots() {
    var seen = new Set();
    return state.spots.filter(function (spot) {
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
    var trail;
    try {
      trail = JSON.parse(localStorage.getItem("kankore_trail"));
    } catch {
      return [];
    }
    if (!Array.isArray(trail)) return [];
    var points = trail.filter(function (point) {
      if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return false;
      if (range.isAll) return true;
      if (!Number.isFinite(point[2])) return false;
      var key = dateKey(new Date(point[2]));
      return key >= range.startKey && key <= range.endKey;
    }).sort((a, b) => a[2] - b[2]);

    var line = [];
    points.forEach(function ([lat, lng], i) {
      var point = [lat, lng];
      if (line.length && i < points.length - 1 &&
          L.latLng(line[line.length - 1]).distanceTo(point) < 10) return;
      line.push(point);
    });
    return line;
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
          parseVisitDate(cellFirstDates.get(KankoreFog.encodeGeohash(lat, lng, 7)));
        return { spot: spot, lat: lat, lng: lng, visitDate: visitDate };
      })
      .filter(function (item) {
        if (!item.visitDate) return range.isAll;
        var key = dateKey(item.visitDate);
        return range.isAll || (key >= range.startKey && key <= range.endKey);
      });
  }

  function render2D(items, trail) {
    trailLayer.clearLayers();
    pins.clearLayers();
    if (trail && trail.length >= 2) {
      if (!map.getPane("kankore-trail")) {
        var trailPane = map.createPane("kankore-trail");
        trailPane.style.zIndex = 660;
        trailPane.style.pointerEvents = "none";
      }
      L.polyline(
        trail,
        { color: "#16a34a", weight: 5, opacity: 0.85, lineCap: "round",
          pane: "kankore-trail", interactive: false }
      ).addTo(trailLayer);
    }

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
        .addTo(pins);
    });
  }

  async function loadPeriod(range, key, id) {
    periodCache.set(key, null); // Reserve this range while the request is pending.
    var query = new URLSearchParams({ from: range.startKey, to: range.endKey });
    var data = await fetchData("api/footprint_summary.php?" + query);
    if (id !== requestId) return;
    if (!Number.isFinite(data?.period_steps) || !Number.isFinite(data?.period_distance_m)) {
      periodCache.delete(key);
      return;
    }
    periodCache.set(key, { steps: data.period_steps, meters: data.period_distance_m });
    if (state.period.kind !== "custom" && state.period.preset !== "month") return;
    var current = resolveRange();
    if (current.startKey === range.startKey && current.endKey === range.endKey) {
      renderSummary(current);
    }
  }

  function renderSummary(range) {
    var preset = state.period.preset;
    var summary = state.summary;
    var steps = preset === "today" ? summary.today_steps :
      preset === "week" ? summary.week_steps :
      preset === "all" ? summary.total_steps : null;
    var meters = preset === "today" ? summary.today_distance_m :
      preset === "week" ? summary.week_distance_m :
      preset === "all" ? summary.total_distance_m : null;
    if (preset === "month" || state.period.kind === "custom") {
      var key = range.startKey + ".." + range.endKey;
      if (!state.loading && !periodCache.has(key)) loadPeriod(range, key, requestId);
      var period = periodCache.get(key);
      steps = period?.steps;
      meters = period?.meters;
    }
    panel.querySelector("#footprint-steps").textContent = Number.isFinite(steps)
      ? steps.toLocaleString("ja-JP") + " 歩" : "—";
    panel.querySelector("#footprint-distance").textContent = !Number.isFinite(meters)
      ? "—" : meters < 1000 ? Math.round(meters) + " m" : (meters / 1000).toFixed(1) + " km";
  }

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

    renderSummary(range);
    if (state.loading) {
      statusEl.textContent = "足跡を読み込み中...";
    } else if (state.loadError) {
      statusEl.textContent = "足跡を読み込めませんでした。";
    } else if (cells && items) {
      if (!items.length && !(trail && trail.length)) {
        statusEl.textContent = "";
        var message = document.createElement("span");
        message.textContent = "この期間の足跡はありません。";
        statusEl.appendChild(message);
        var guide = document.createElement("span");
        if (state.loggedIn === false) {
          guide.textContent = "ログインすると、記録した足跡が表示されます。";
        } else if (window.KankoreFootprint &&
            typeof window.KankoreFootprint.isEnabled === "function" &&
            window.KankoreFootprint.isEnabled() === false) {
          guide.textContent = "マイページで記録をONにして歩くと、ここに表示されます。";
        } else {
          guide.textContent = "記録ONのまま少し歩くと、通った道筋に線が表示されます。";
        }
        statusEl.appendChild(document.createElement("br"));
        statusEl.appendChild(guide);
        if (state.loggedIn !== false && window.KankoreFootprint &&
            typeof window.KankoreFootprint.isEnabled === "function" &&
            window.KankoreFootprint.isEnabled() === false) {
          var link = document.createElement("a");
          link.href = "mypage.html";
          link.textContent = "マイページで記録をONにする";
          statusEl.appendChild(document.createElement("br"));
          statusEl.appendChild(link);
        }
      } else {
        statusEl.textContent = "道筋 " + (trail ? trail.length : 0) +
          "点・訪問スポット " + items.length + "件";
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

  function render(fit = true) {
    var range = resolveRange();
    var items = visitedItems(range);
    var trail = trailPoints(range);
    renderPanel(filteredCells(range), items, trail);
    renderSelected(items);
    render2D(items, trail);
    if (!fit) return;

    var extent = trail.concat(items.map(item => [item.lat, item.lng]));
    if (!extent.length) {
      for (var { bounds: b } of state.fogCells) {
        extent.push([b.minLat, b.minLng], [b.maxLat, b.maxLng]);
      }
    }
    if (extent.length) map.fitBounds(extent, { padding: [40, 40], animate: false });
    else map.setView([34.69, 135.19], 12, { animate: false });
  }

  function selectItem(item) {
    state.selectedSpotId = Number(item.spot.spot_id);
    render(false);
  }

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
      render(false);
    });

  document.addEventListener("kankore-footprint-updated", loadData);
  loadData();
})();
