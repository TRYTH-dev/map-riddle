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
  preview.style.cssText = 'position:absolute;left:12px;bottom:52px;z-index:660;background:rgba(255,255,255,.95);border:1px solid #cbd5e1;border-radius:12px;padding:8px 12px;font-size:12px;color:#0f172a;display:none;pointer-events:none;box-shadow:0 4px 16px rgba(15,23,42,.15);';
  mapEl.appendChild(preview);

  function trailDistanceM() {
    var total = 0;
    for (var i = 1; i < trail.length; i++) {
      var dLat = (trail[i][0] - trail[i-1][0]) * 111320;
      var dLng = (trail[i][1] - trail[i-1][1]) * 111320 * Math.cos(trail[i][0] * Math.PI / 180);
      total += Math.sqrt(dLat * dLat + dLng * dLng);
    }
    return total;
  }
  function isEnabled() {
    try { return localStorage.getItem('kankore_footprint_enabled') === '1'; } catch (e) { return false; }
  }

  function updatePreview() {
    var enabled = false;
    try { enabled = localStorage.getItem('kankore_footprint_enabled') === '1'; } catch (e) {}
    preview.style.display = enabled ? 'block' : 'none';
    if (!enabled) return;
    var dist = trailDistanceM();
    var distText = dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m';
    preview.textContent = '足跡記録中 ・ ' + trail.length + '地点 ・ ' + distText;
  }
  function drawTrail() {
    var leafletMap = getMap();
    if (!leafletMap) return;
    if (!isEnabled()) {
      if (trailLine) { leafletMap.removeLayer(trailLine); trailLine = null; }
      return;
    }
    // 位置情報が取得できていない間は、足跡の線も出さず曇りのままにする。
    if (!currentPos) {
      if (trailLine) { leafletMap.removeLayer(trailLine); trailLine = null; }
      return;
    }
    if (trail.length < 2) return;
    // 霧キャンバス（z-index 650）より上に線を描く。
    if (!leafletMap.getPane('kankore-trail')) {
      var pane = leafletMap.createPane('kankore-trail');
      pane.style.zIndex = 660;
      pane.style.pointerEvents = 'none';
    }
    if (trailLine) trailLine.setLatLngs(trail);
    else trailLine = L.polyline(trail, { color: '#16a34a', weight: 5, opacity: 0.85, lineCap: 'round', pane: 'kankore-trail', interactive: false }).addTo(leafletMap);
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
    if (!isEnabled()) {
      canvas.style.display = 'none';
      return;
    }
    canvas.style.display = '';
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
    // 位置情報が取得できていない間は、歩いた所も晴れさせず全体を曇りのままにする。
    if (!currentPos) return;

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
  setInterval(function () { draw(); drawTrail(); updatePreview(); }, 2000);
  window.addEventListener('resize', draw);
  document.addEventListener('kankore-footprint-updated', loadCells);
  if (navigator.geolocation) {
    navigator.geolocation.watchPosition(function (pos) {
      currentPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      var enabled = false;
      try { enabled = localStorage.getItem('kankore_footprint_enabled') === '1'; } catch (e) {}
      if (enabled && pos.coords.accuracy <= 100) recordTrail(currentPos.lat, currentPos.lng);
      draw();
    }, function () {
      currentPos = null;
      draw();
    }, { enableHighAccuracy: true, maximumAge: 10000 });
  }
})();
