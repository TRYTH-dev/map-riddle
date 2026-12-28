// 足あと記録（Web版）: ONの間、ページを開いている間だけ現在地を記録し、
// 日ごとの移動距離と訪問セル（geohash精度7）を api/footprint_aggregates.php へ送る。
// 通った道筋のポイント列はブラウザ内（localStorage）にだけ保存し、サーバーへは送らない。
(function () {
  var ENABLED_KEY = 'kankore_footprint_enabled';
  var STATE_KEY = 'kankore_footprint_state';
  var TRAIL_KEY = 'kankore_footprint_trail';
  var TRAIL_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
  var TRAIL_MAX_POINTS = 20000;
  var watchId = null;
  var lastPoint = null;
  var lastSentAt = 0;

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function loadState() {
    try {
      var s = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (s && s.daily && s.cells) return s;
    } catch (e) {}
    return { daily: {}, cells: {} };
  }
  function saveState(s) { localStorage.setItem(STATE_KEY, JSON.stringify(s)); }
  function loadTrail() {
    try {
      var a = JSON.parse(localStorage.getItem(TRAIL_KEY) || '[]');
      if (Array.isArray(a)) return a;
    } catch (e) {}
    return [];
  }
  function appendTrailPoint(point) {
    var cutoff = Date.now() - TRAIL_MAX_AGE_MS;
    var trail = loadTrail().filter(function (p) { return p && p.t >= cutoff; });
    trail.push({
      t: Date.now(),
      lat: Math.round(point.lat * 1e6) / 1e6,
      lng: Math.round(point.lng * 1e6) / 1e6
    });
    if (trail.length > TRAIL_MAX_POINTS) {
      trail = trail.slice(trail.length - TRAIL_MAX_POINTS);
    }
    try { localStorage.setItem(TRAIL_KEY, JSON.stringify(trail)); } catch (e) {}
  }
  function isEnabled() { return localStorage.getItem(ENABLED_KEY) === '1'; }

  function encodeGeohash(lat, lng, precision) {
    var base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
    var latRange = [-90, 90], lngRange = [-180, 180];
    var hash = '', bits = 0, ch = 0, even = true;
    while (hash.length < precision) {
      var range = even ? lngRange : latRange;
      var value = even ? lng : lat;
      var mid = (range[0] + range[1]) / 2;
      if (value >= mid) { ch = (ch << 1) + 1; range[0] = mid; }
      else { ch = ch << 1; range[1] = mid; }
      even = !even;
      if (++bits === 5) { hash += base32[ch]; bits = 0; ch = 0; }
    }
    return hash;
  }
  function distanceM(a, b) {
    var R = 6371000, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  function sendAggregates(force) {
    var now = Date.now();
    if (!force && now - lastSentAt < 60000) return;
    lastSentAt = now;
    var state = loadState();
    var daily = Object.keys(state.daily).map(function (date) {
      return { date: date, distance_m: Math.round(state.daily[date]) };
    });
    var cells = Object.keys(state.cells).map(function (cell) {
      return { cell: cell, first_date: state.cells[cell].first, last_date: state.cells[cell].last };
    });
    if (!daily.length && !cells.length) return;
    fetch('/api/footprint_aggregates.php', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ daily: daily, cells: cells })
    }).catch(function () {});
  }

  function onPosition(pos) {
    var point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    if (pos.coords.accuracy && pos.coords.accuracy > 100) return;
    var state = loadState();
    var today = todayKey();
    if (lastPoint) {
      var moved = distanceM(lastPoint, point);
      if (moved >= 10 && moved <= 500) {
        state.daily[today] = (state.daily[today] || 0) + moved;
      } else if (moved < 10) {
        return;
      }
    }
    lastPoint = point;
    appendTrailPoint(point);
    var cell = encodeGeohash(point.lat, point.lng, 7);
    if (!state.cells[cell]) state.cells[cell] = { first: today, last: today };
    else state.cells[cell].last = today;
    saveState(state);
    sendAggregates(false);
    document.dispatchEvent(new CustomEvent('kankore-footprint-updated'));
  }

  function start() {
    if (watchId !== null || !navigator.geolocation) return;
    watchId = navigator.geolocation.watchPosition(onPosition, function () {}, {
      enableHighAccuracy: true, maximumAge: 10000, timeout: 20000
    });
  }
  function stop() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    lastPoint = null;
    sendAggregates(true);
  }

  window.KankoreFootprint = {
    isEnabled: isEnabled,
    setEnabled: function (on) {
      localStorage.setItem(ENABLED_KEY, on ? '1' : '0');
      if (on) start(); else stop();
    },
    getTrail: function () {
      var cutoff = Date.now() - TRAIL_MAX_AGE_MS;
      return loadTrail().filter(function (p) {
        return p && p.t >= cutoff &&
          isFinite(p.lat) && isFinite(p.lng);
      });
    },
    deleteLocalData: function () {
      localStorage.removeItem(STATE_KEY);
      localStorage.removeItem(TRAIL_KEY);
      lastPoint = null;
    }
  };

  if (isEnabled()) start();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') sendAggregates(true);
  });
})();
