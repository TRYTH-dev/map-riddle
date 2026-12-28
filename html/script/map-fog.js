// 霧表示（Web版）: 歩いたエリアだけ霧が晴れて見える。
// 訪問セル（geohash精度7）と現在地の周りを透明にくり抜く。2D・3D両対応。
(function () {
  var mapEl = document.getElementById('map');
  if (!mapEl || typeof L === 'undefined') return;
  var parentEl = mapEl.parentElement || mapEl;

  // 2D用霧キャンバス（Leafletマップ内）
  var canvas = document.createElement('canvas');
  canvas.id = 'map-fog';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:650;';
  mapEl.style.position = mapEl.style.position || 'relative';
  mapEl.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  // 3D用霧キャンバス（MapLibreマップの直後。検索パネルや操作ボタンより下）
  var canvas3d = document.createElement('canvas');
  canvas3d.id = 'map-fog-3d';
  canvas3d.setAttribute('aria-hidden', 'true');
  canvas3d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:500;display:none;';
  var map3dEl = document.getElementById('map-3d');
  if (map3dEl && map3dEl.parentElement === parentEl) {
    map3dEl.insertAdjacentElement('afterend', canvas3d);
  } else {
    parentEl.appendChild(canvas3d);
  }
  var ctx3d = canvas3d.getContext('2d');

  var cells = [];
  var currentPos = null;
  var trail = [];
  try { trail = JSON.parse(localStorage.getItem('kankore_trail') || '[]'); } catch (e) {}
  var trailLine = null;

  // 足跡記録中の表示は2D・3Dどちらでも見えるよう、マップの外側に置く
  var preview = document.createElement('div');
  preview.id = 'footprint-preview';
  preview.style.cssText = 'position:absolute;left:12px;bottom:52px;z-index:660;background:rgba(255,255,255,.95);border:1px solid #cbd5e1;border-radius:12px;padding:8px 12px;font-size:12px;color:#0f172a;display:none;pointer-events:none;box-shadow:0 4px 16px rgba(15,23,42,.15);';
  parentEl.appendChild(preview);

  function trailDistanceM() {
    var total = 0;
    for (var i = 1; i < trail.length; i++) {
      var dLat = (trail[i][0] - trail[i-1][0]) * 111320;
      var dLng = (trail[i][1] - trail[i-1][1]) * 111320 * Math.cos(trail[i][0] * Math.PI / 180);
      total += Math.sqrt(dLat * dLat + dLng * dLng);
    }
    return total;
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
    draw();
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
  function getMap3D() {
    try {
      if (window.__kuroMap3D && window.__kuroMap3D.isActive()) {
        return window.__kuroMap3D.getMap();
      }
    } catch (e) {}
    return null;
  }

  // project(lat, lng, radiusM) -> {x, y, r} で霧を描く共通処理
  function drawFog(c, targetCanvas, rect, project) {
    var dpr = window.devicePixelRatio || 1;
    targetCanvas.width = rect.width * dpr;
    targetCanvas.height = rect.height * dpr;
    targetCanvas.style.width = rect.width + 'px';
    targetCanvas.style.height = rect.height + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, rect.width, rect.height);
    c.fillStyle = 'rgba(128,128,128,0.35)';
    c.fillRect(0, 0, rect.width, rect.height);
    // 位置情報が取得できていない間は、歩いた所も晴れさせず全体を曇りのままにする。
    if (!currentPos) return;

    c.globalCompositeOperation = 'destination-out';
    function clearCircle(lat, lng, radiusM) {
      var p = project(lat, lng, radiusM);
      if (!p) return;
      var grad = c.createRadialGradient(p.x, p.y, p.r * 0.55, p.x, p.y, p.r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = grad;
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      c.fill();
    }
    cells.forEach(function (cell) {
      var center = decodeCenter(cell.cell || cell);
      if (center) clearCircle(center.lat, center.lng, center.latSpan * 111320 * 0.9);
    });
    trail.forEach(function (pt) { clearCircle(pt[0], pt[1], 70); });
    if (currentPos) clearCircle(currentPos.lat, currentPos.lng, 90);
  }

  function draw() {
    var map3D = getMap3D();
    if (map3D) {
      // 3D表示中は3D用キャンバスに、2Dと同じ霧と足跡ラインを描く
      canvas3d.style.display = 'block';
      var rect3d = parentEl.getBoundingClientRect();
      if (rect3d.width === 0) return;
      var project3d = function (lat, lng, radiusM) {
        try {
          var p = map3D.project([lng, lat]);
          var edge = map3D.project([lng, lat + radiusM / 111320]);
          var r = Math.max(12, Math.abs(p.y - edge.y));
          return { x: p.x, y: p.y, r: r };
        } catch (e) { return null; }
      };
      drawFog(ctx3d, canvas3d, rect3d, project3d);
      // 足跡ラインを霧の上に描く（位置情報取得中のみ）
      if (currentPos && trail.length >= 2) {
        ctx3d.globalCompositeOperation = 'source-over';
        ctx3d.strokeStyle = 'rgba(22,163,74,0.85)';
        ctx3d.lineWidth = 5;
        ctx3d.lineCap = 'round';
        ctx3d.lineJoin = 'round';
        ctx3d.beginPath();
        trail.forEach(function (pt, i) {
          var p = project3d(pt[0], pt[1], 0);
          if (!p) return;
          if (i === 0) ctx3d.moveTo(p.x, p.y); else ctx3d.lineTo(p.x, p.y);
        });
        ctx3d.stroke();
      }
      return;
    }
    canvas3d.style.display = 'none';
    var leafletMap = getMap();
    var rect = mapEl.getBoundingClientRect();
    if (!leafletMap || rect.width === 0) return;
    drawFog(ctx, canvas, rect, function (lat, lng, radiusM) {
      var p = leafletMap.latLngToContainerPoint([lat, lng]);
      var edge = leafletMap.latLngToContainerPoint([lat + radiusM / 111320, lng]);
      return { x: p.x, y: p.y, r: Math.max(12, Math.abs(p.y - edge.y)) };
    });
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

  var bound3D = null;
  function bind3D() {
    var map3D = null;
    try {
      if (window.__kuroMap3D) map3D = window.__kuroMap3D.getMap();
    } catch (e) {}
    if (!map3D || bound3D === map3D) return;
    bound3D = map3D;
    ['move', 'zoom', 'pitch', 'rotate', 'resize'].forEach(function (ev) {
      map3D.on(ev, draw);
    });
  }

  function bind() {
    var leafletMap = getMap();
    if (!leafletMap) { setTimeout(bind, 500); return; }
    leafletMap.on('move zoom resize', draw);
    drawTrail();
    loadCells();
  }
  bind();
  setInterval(function () { bind3D(); draw(); drawTrail(); updatePreview(); }, 2000);
  window.addEventListener('resize', draw);
  document.addEventListener('kankore-footprint-updated', loadCells);
  var toggle3d = document.getElementById('map-3d-toggle');
  if (toggle3d) {
    toggle3d.addEventListener('click', function () {
      setTimeout(function () { bind3D(); draw(); updatePreview(); }, 350);
      setTimeout(draw, 1000);
    });
  }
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
