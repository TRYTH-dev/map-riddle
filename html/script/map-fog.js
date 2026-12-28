// 霧表示（Web版）: 歩いたエリアだけ霧が晴れて見える。
// 訪問セル（geohash精度7）と現在地の周りを透明にくり抜く。
(function () {
  var mapEl = document.getElementById('map');
  if (!mapEl || typeof L === 'undefined') return;

  var canvas = document.createElement('canvas');
  canvas.id = 'map-fog';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:650;';
  mapEl.style.position = mapEl.style.position || 'relative';
  mapEl.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var cells = [];
  var currentPos = null;
  var trail = [];
  try { trail = JSON.parse(localStorage.getItem('kankore_trail') || '[]'); } catch (e) {}
  var trailLine = null;
  var preview = document.createElement('div');
  preview.id = 'footprint-preview';
  preview.style.cssText = 'position:absolute;left:12px;bottom:96px;z-index:660;background:rgba(255,255,255,.95);border:1px solid #cbd5e1;border-radius:12px;padding:8px 12px;font-size:12px;color:#0f172a;display:none;pointer-events:none;box-shadow:0 4px 16px rgba(15,23,42,.15);';
  (mapEl.parentElement || mapEl).appendChild(preview);

  var panel = document.createElement('div');
  panel.id = 'footprint-play-panel';
  panel.style.cssText = 'position:absolute;left:12px;top:190px;z-index:670;background:rgba(255,255,255,.97);border:1px solid #cbd5e1;border-radius:16px;padding:12px 14px;font-size:13px;color:#0f172a;display:none;box-shadow:0 8px 24px rgba(15,23,42,.18);min-width:260px;';
  panel.innerHTML =
    '<div style="display:flex;gap:14px;align-items:center;margin-bottom:10px;">' +
    ['今日','今週','今月','全期間'].map(function (label, i) {
      return '<button type="button" data-range="' + i + '" style="border:none;background:' + (i===3?'#2563eb':'transparent') + ';color:' + (i===3?'#fff':'#0f172a') + ';border-radius:8px;padding:5px 10px;font-size:13px;cursor:pointer;">' + label + '</button>';
    }).join('') +
    '<button type="button" id="footprint-panel-toggle" style="margin-left:auto;border:none;background:transparent;cursor:pointer;font-size:13px;">▲</button></div>' +
    '<div style="display:flex;align-items:center;margin:8px 0;"><span style="width:64px;">開始日</span><span style="flex:1;text-align:center;"><span style="color:#94a3b8;margin-right:12px;">‹</span><span id="footprint-start">-</span><span style="color:#94a3b8;margin-left:12px;">›</span></span></div>' +
    '<div style="display:flex;align-items:center;margin:8px 0;"><span style="width:64px;">終了日</span><span style="flex:1;text-align:center;"><span style="color:#94a3b8;margin-right:12px;">‹</span><span id="footprint-end">-</span><span style="color:#94a3b8;margin-left:12px;">›</span></span></div>' +
    '<button type="button" id="footprint-play" style="border:none;background:#2563eb;color:#fff;border-radius:8px;padding:7px 18px;font-size:13px;cursor:pointer;">再生</button>';
  (mapEl.parentElement || mapEl).appendChild(panel);
  var rangeDays = [0, 7, 30, Infinity];
  var selectedRange = 3;
  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '/' + String(d.getMonth()+1).padStart(2,'0') + '/' + String(d.getDate()).padStart(2,'0');
  }
  function recordedTrail() {
    var pts = trail.slice();
    if (window.KankoreFootprint && typeof window.KankoreFootprint.getTrail === 'function') {
      try {
        window.KankoreFootprint.getTrail().forEach(function (pt) {
          if (pt && isFinite(Number(pt.lat)) && isFinite(Number(pt.lng))) {
            pts.push([Number(pt.lat), Number(pt.lng), Number(pt.t) || Date.now()]);
          }
        });
      } catch (e) {}
    }
    pts.sort(function (a, b) { return (a[2] || 0) - (b[2] || 0); });
    return pts;
  }
  function filteredTrail() {
    var all = recordedTrail();
    var days = rangeDays[selectedRange];
    if (!isFinite(days)) return all;
    var from = Date.now() - days * 86400000;
    if (days === 0) { var d = new Date(); d.setHours(0,0,0,0); from = d.getTime(); }
    return all.filter(function (pt) { return (pt[2] || 0) >= from; });
  }
  function placePanel() {
    var search = document.querySelector('.search-panel');
    if (!search) return;
    var mapRect = (panel.parentElement || mapEl).getBoundingClientRect();
    var rect = search.getBoundingClientRect();
    panel.style.top = (rect.bottom - mapRect.top + 10) + 'px';
    panel.style.left = Math.max(12, rect.left - mapRect.left) + 'px';
    panel.style.width = rect.width + 'px';
    panel.style.boxSizing = 'border-box';
  }
  function refreshPanel() {
    placePanel();
    var pts = filteredTrail();
    var startEl = document.getElementById('footprint-start');
    var endEl = document.getElementById('footprint-end');
    var statsEl = document.getElementById('footprint-panel-stats');
    if (pts.length) {
      startEl.textContent = fmtDate(pts[0][2] || Date.now());
      endEl.textContent = fmtDate(pts[pts.length-1][2] || Date.now());
    } else { startEl.textContent = fmtDate(Date.now()); endEl.textContent = fmtDate(Date.now()); }
    if (statsEl) statsEl.textContent = '';
    if (trailLine) trailLine.setLatLngs(pts.map(function (pt) { return [pt[0], pt[1]]; }));
  }
  var collapsed = false;
  document.getElementById('footprint-panel-toggle').addEventListener('click', function () {
    collapsed = !collapsed;
    var playBtn = document.getElementById('footprint-play');
    var headerRow = panel.querySelector('[data-range]').parentElement;
    var dateRows = panel.querySelectorAll('div');
    if (collapsed) {
      // 1行表示: 今日 今週 今月 全期間 再生 ▼
      headerRow.appendChild(playBtn);
      headerRow.appendChild(this);
      panel.querySelectorAll('#footprint-start, #footprint-end').forEach(function (el) {
        el.parentElement.style.display = 'none';
      });
      this.textContent = '▼';
    } else {
      panel.appendChild(playBtn);
      headerRow.appendChild(this);
      panel.querySelectorAll('#footprint-start, #footprint-end').forEach(function (el) {
        el.parentElement.style.display = '';
      });
      this.textContent = '▲';
    }
  });
  panel.querySelectorAll('[data-range]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      selectedRange = Number(btn.getAttribute('data-range'));
      panel.querySelectorAll('[data-range]').forEach(function (b) {
        var active = b === btn;
        b.style.background = active ? '#2563eb' : 'transparent';
        b.style.color = active ? '#fff' : '#0f172a';
      });
      refreshPanel();
    });
  });
  var playTimer = null, playMarker = null;
  document.getElementById('footprint-play').addEventListener('click', function () {
    var pts = filteredTrail();
    var leafletMap = getMap();
    if (!leafletMap || pts.length < 2) return;
    if (playTimer) { clearInterval(playTimer); playTimer = null; }
    if (playMarker) { leafletMap.removeLayer(playMarker); }
    // 3D表示中は3Dマップ側でも再生する
    var map3dEl = document.getElementById('map-3d');
    var is3dVisible = map3dEl && map3dEl.style.display !== 'none' && map3dEl.offsetParent !== null;
    var map3d = (window.__kuroMap3D && (window.__kuroMap3D.isActive() || is3dVisible)) ? window.__kuroMap3D.getMap() : null;
    if (map3d) {
      var coords = pts.map(function (pt) { return [pt[1], pt[0]]; });
      var lineData = { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } };
      if (map3d.getSource('footprint-play-line')) map3d.getSource('footprint-play-line').setData(lineData);
      else {
        map3d.addSource('footprint-play-line', { type: 'geojson', data: lineData });
        map3d.addLayer({ id: 'footprint-play-line', type: 'line', source: 'footprint-play-line',
          paint: { 'line-color': '#16a34a', 'line-width': 5, 'line-opacity': 0.85 } });
      }
      var bounds = coords.reduce(function (b, c) {
        return [[Math.min(b[0][0], c[0]), Math.min(b[0][1], c[1])], [Math.max(b[1][0], c[0]), Math.max(b[1][1], c[1])]];
      }, [coords[0].slice(), coords[0].slice()]);
      map3d.fitBounds(bounds, { padding: 40 });
      var markerEl = document.createElement('div');
      markerEl.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#3b82f6;border:3px solid #2563eb;';
      var marker3d = new maplibregl.Marker({ element: markerEl }).setLngLat(coords[0]).addTo(map3d);
      var j = 0;
      playTimer = setInterval(function () {
        j++;
        if (j >= coords.length) { clearInterval(playTimer); playTimer = null; return; }
        marker3d.setLngLat(coords[j]);
        map3d.panTo(coords[j], { animate: false });
      }, 300);
      return;
    }
    leafletMap.fitBounds(pts.map(function (pt) { return [pt[0], pt[1]]; }), { padding: [40, 40] });
    playMarker = L.circleMarker([pts[0][0], pts[0][1]], { radius: 9, color: '#2563eb', fillColor: '#3b82f6', fillOpacity: 1 }).addTo(leafletMap);
    var i = 0;
    playTimer = setInterval(function () {
      i++;
      if (i >= pts.length) { clearInterval(playTimer); playTimer = null; return; }
      playMarker.setLatLng([pts[i][0], pts[i][1]]);
      leafletMap.panTo([pts[i][0], pts[i][1]], { animate: false });
    }, 300);
  });
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('#footprint-map-btn, button, a');
    if (!btn || btn.textContent.trim() !== '足跡') return;
    var open = panel.style.display !== 'block';
    panel.style.display = open ? 'block' : 'none';
    if (open) refreshPanel();
  });
  function trailDistanceM() {
    var total = 0;
    for (var i = 1; i < trail.length; i++) {
      var dLat = (trail[i][0] - trail[i-1][0]) * 111320;
      var dLng = (trail[i][1] - trail[i-1][1]) * 111320 * Math.cos(trail[i][0] * Math.PI / 180);
      total += Math.sqrt(dLat * dLat + dLng * dLng);
    }
    return total;
  }
  var recordingNotification = null;
  function updateRecordingNotification(enabled) {
    if (!('Notification' in window)) return;
    if (!enabled) {
      if (recordingNotification) { recordingNotification.close(); recordingNotification = null; }
      return;
    }
    if (recordingNotification) return;
    function show() {
      try {
        recordingNotification = new Notification('観コレ', {
          body: '足跡を記録しています',
          tag: 'kankore-footprint-recording',
          renotify: false
        });
        recordingNotification.onclose = function () { recordingNotification = null; };
      } catch (e) {}
    }
    if (Notification.permission === 'granted') show();
    else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then(function (result) {
        if (result === 'granted') show();
      });
    }
  }
  function updatePreview() {
    var enabled = false;
    try { enabled = localStorage.getItem('kankore_footprint_enabled') === '1'; } catch (e) {}
    preview.style.display = enabled ? 'block' : 'none';
    updateRecordingNotification(enabled);
    if (!enabled) return;
    var dist = trailDistanceM();
    var distText = dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m';
    preview.textContent = '足跡記録中 ・ ' + trail.length + '地点 ・ ' + distText;
  }
  function drawTrail() {
    var leafletMap = getMap();
    if (!leafletMap || trail.length < 2) return;
    if (trailLine) trailLine.setLatLngs(trail);
    else trailLine = L.polyline(trail, { color: '#16a34a', weight: 5, opacity: 0.85, lineCap: 'round' }).addTo(leafletMap);
  }
  function recordTrail(lat, lng) {
    var last = trail[trail.length - 1];
    if (last) {
      var dLat = (lat - last[0]) * 111320;
      var dLng = (lng - last[1]) * 111320 * Math.cos(lat * Math.PI / 180);
      if (Math.sqrt(dLat * dLat + dLng * dLng) < 10) return;
    }
    trail.push([lat, lng, Date.now()]);
    if (trail.length > 5000) trail = trail.slice(-5000);
    try { localStorage.setItem('kankore_trail', JSON.stringify(trail)); } catch (e) {}
    drawTrail();
    updatePreview();
  }

  function decodeCenter(cell) {
    var base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
    var latRange = [-90, 90], lngRange = [-180, 180], even = true;
    for (var i = 0; i < cell.length; i++) {
      var ch = base32.indexOf(cell[i]);
      if (ch < 0) return null;
      for (var bit = 4; bit >= 0; bit--) {
        var range = even ? lngRange : latRange;
        var mid = (range[0] + range[1]) / 2;
        if ((ch >> bit) & 1) range[0] = mid; else range[1] = mid;
        even = !even;
      }
    }
    return {
      lat: (latRange[0] + latRange[1]) / 2,
      lng: (lngRange[0] + lngRange[1]) / 2,
      latSpan: latRange[1] - latRange[0]
    };
  }

  function getMap() {
    try { return map; } catch (e) { return null; }
  }

  function draw() {
    var leafletMap = getMap();
    var rect = mapEl.getBoundingClientRect();
    if (!leafletMap || rect.width === 0) return;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.fillStyle = 'rgba(128,128,128,0.35)';
    ctx.fillRect(0, 0, rect.width, rect.height);

    ctx.globalCompositeOperation = 'destination-out';
    function clearCircle(lat, lng, radiusM) {
      var p = leafletMap.latLngToContainerPoint([lat, lng]);
      var edge = leafletMap.latLngToContainerPoint([lat + radiusM / 111320, lng]);
      var r = Math.max(12, Math.abs(p.y - edge.y));
      var grad = ctx.createRadialGradient(p.x, p.y, r * 0.55, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    cells.forEach(function (c) {
      var center = decodeCenter(c.cell || c);
      if (center) clearCircle(center.lat, center.lng, center.latSpan * 111320 * 0.9);
    });
    trail.forEach(function (pt) { clearCircle(pt[0], pt[1], 70); });
    if (currentPos) clearCircle(currentPos.lat, currentPos.lng, 90);
  }

  function loadCells() {
    var local = [];
    try {
      var state = JSON.parse(localStorage.getItem('kankore_footprint_state') || 'null');
      if (state && state.cells) local = Object.keys(state.cells).map(function (cell) { return { cell: cell }; });
    } catch (e) {}
    cells = local;
    draw();
    fetch('api/footprint_summary.php', { credentials: 'include', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.cells && d.cells.length) { cells = d.cells; draw(); }
      })
      .catch(function () {});
  }

  function bind() {
    var leafletMap = getMap();
    if (!leafletMap) { setTimeout(bind, 500); return; }
    leafletMap.on('move zoom resize', draw);
    drawTrail();
    loadCells();
  }
  bind();
  setInterval(function () { draw(); drawFog3d(); updatePreview(); }, 2000);
  var fog3dCanvas = null;
  function drawFog3d() {
    var el = document.getElementById('map-3d');
    if (!el || el.style.display === 'none' || el.offsetParent === null) return;
    var map3d = window.__kuroMap3D ? window.__kuroMap3D.getMap() : null;
    if (!map3d) return;
    if (!fog3dCanvas) {
      fog3dCanvas = document.createElement('canvas');
      fog3dCanvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:5;';
      el.appendChild(fog3dCanvas);
    }
    var rect = el.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    fog3dCanvas.width = rect.width * dpr;
    fog3dCanvas.height = rect.height * dpr;
    fog3dCanvas.style.width = rect.width + 'px';
    fog3dCanvas.style.height = rect.height + 'px';
    var c = fog3dCanvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, rect.width, rect.height);
    c.fillStyle = 'rgba(128,128,128,0.35)';
    c.fillRect(0, 0, rect.width, rect.height);
    c.globalCompositeOperation = 'destination-out';
    function clear3d(lat, lng, radiusM) {
      var p = map3d.project([lng, lat]);
      var edge = map3d.project([lng, lat + radiusM / 111320]);
      var r = Math.max(12, Math.abs(p.y - edge.y));
      var grad = c.createRadialGradient(p.x, p.y, r * 0.55, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = grad;
      c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
    }
    cells.forEach(function (cell) {
      var center = decodeCenter(cell.cell || cell);
      if (center) clear3d(center.lat, center.lng, center.latSpan * 111320 * 0.9);
    });
    recordedTrail().forEach(function (pt) { clear3d(pt[0], pt[1], 70); });
    if (currentPos) clear3d(currentPos.lat, currentPos.lng, 90);
  }
  window.addEventListener('resize', draw);
  document.addEventListener('kankore-footprint-updated', loadCells);
  if (navigator.geolocation) {
    navigator.geolocation.watchPosition(function (pos) {
      currentPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      var enabled = false;
      try { enabled = localStorage.getItem('kankore_footprint_enabled') === '1'; } catch (e) {}
      if (enabled && pos.coords.accuracy <= 100) recordTrail(currentPos.lat, currentPos.lng);
      draw();
    }, function () {}, { enableHighAccuracy: true, maximumAge: 10000 });
  }
})();
