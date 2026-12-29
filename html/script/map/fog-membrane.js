(function () {
  'use strict';

  const FOG_COLOR = '#808080';
  const OPACITY = { far: 0.35, mid: 0.2, near: 0.08 };
  const BELOW_LAYER_ID = 'tunnel_motorway_link_casing';
  const GEOHASH_BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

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

  // Ported from app/src/components/map/corridorGeometry.ts
  const CORRIDOR_RADIUS_M = 40;
  const FOG_MAX_HOLES = 20000;
  const FOG_MAX_FEATURES = 60000;
  const MAX_GRID_CELLS = 400000;
  const WORLD_RING = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distanceSq(x, y, [[ax, ay], [bx, by]]) {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq ? clamp(((x - ax) * dx + (y - ay) * dy) / lengthSq, 0, 1) : 0;
    return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
  }

  function dilate(input, visitedCount) {
    const output = new Map(input);
    for (const [i, j] of input.values()) {
      for (let x = i - 1; x <= i + 1; x++) {
        for (let y = j - 1; y <= j + 1; y++) {
          output.set(`${x}:${y}`, [x, y]);
          // Count the world feature, all holes and the two feather bands.
          if (1 + output.size + (output.size - visitedCount) > FOG_MAX_FEATURES) return null;
        }
      }
    }
    return output;
  }

  function buildCorridorFogGeoJson(
    segments,
    legacyCells,
    viewportBounds,
    _fallbackCenter
  ) {
    const coordinates = [WORLD_RING];
    const result = {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { zone: 'far' },
        geometry: { type: 'Polygon', coordinates },
      }],
    };
    if (!Array.isArray(viewportBounds) || viewportBounds.length !== 4 ||
        !Number.isFinite(viewportBounds[0]) || !Number.isFinite(viewportBounds[1]) ||
        !Number.isFinite(viewportBounds[2]) || !Number.isFinite(viewportBounds[3])) return result;

    const [west, south, east, north] = viewportBounds;
    const wrapsAntimeridian = west > east;
    const lngSpan = Math.max(0.001, wrapsAntimeridian ? 360 - (west - east) : east - west);
    const latMargin = Math.max(0.001, north - south) * 0.5;
    const expSouth = Math.max(-85, south - latMargin);
    const expNorth = Math.min(85, north + latMargin);
    const expWestRaw = west - lngSpan * 0.5;
    const expWest = Math.max(-180, expWestRaw);
    const expEast = Math.min(180, east + lngSpan * 0.5);
    const centerLat = (south + north) / 2;
    const metersPerDegLat = 110540;
    const metersPerDegLng = 111320 * Math.max(0.1, Math.cos((centerLat * Math.PI) / 180));
    const widthM = lngSpan * 2 * metersPerDegLng;
    const heightM = (expNorth - expSouth) * metersPerDegLat;
    if (heightM <= 0) return result;

    const toX = (lng) => {
      const offset = lng - expWestRaw;
      return (offset - 360 * Math.floor(offset / 360)) * metersPerDegLng;
    };
    const toY = (lat) => (lat - expSouth) * metersPerDegLat;
    let stepM = clamp(Math.min(widthM, heightM) / 110, 15, 60);
    let cols = Math.ceil(widthM / stepM);
    let rows = Math.ceil(heightM / stepM);
    if (cols * rows > MAX_GRID_CELLS) {
      stepM *= Math.sqrt((cols * rows) / MAX_GRID_CELLS);
      cols = Math.ceil(widthM / stepM);
      rows = Math.ceil(heightM / stepM);
    }

    // Include cells touching either boundary of a closed rectangle.
    function forEachCell(
      left, bottom, right, top,
      visit
  ) {
      const i0 = Math.max(0, Math.ceil(left / stepM) - 1);
      const i1 = Math.min(cols - 1, Math.floor(right / stepM));
      const j0 = Math.max(0, Math.ceil(bottom / stepM) - 1);
      const j1 = Math.min(rows - 1, Math.floor(top / stepM));
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) visit(i, j);
      }
    }

    const margin = CORRIDOR_RADIUS_M + stepM;
    const radius = CORRIDOR_RADIUS_M + stepM * 0.75;
    const pieces = [];
    const buckets = new Map();
    for (const segment of segments) {
      let left = Infinity;
      let bottom = Infinity;
      let right = -Infinity;
      let top = -Infinity;
      const points = segment.map(([lng, lat]) => {
        const x = toX(lng);
        const y = toY(lat);
        left = Math.min(left, x);
        right = Math.max(right, x);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
        return [x, y];
      });
      if (right < -margin || left > widthM + margin || top < -margin || bottom > heightM + margin) {
        continue;
      }

      // A lone fix is a zero-length piece.
      for (let k = points.length === 1 ? 0 : 1; k < points.length; k++) {
        const a = points[k - 1] ?? points[k];
        const b = points[k];
        const index = pieces.push([a, b]) - 1;
        forEachCell(
          Math.min(a[0], b[0]) - radius, Math.min(a[1], b[1]) - radius,
          Math.max(a[0], b[0]) + radius, Math.max(a[1], b[1]) + radius,
          (i, j) => {
            const key = `${i}:${j}`;
            const bucket = buckets.get(key);
            if (bucket) bucket.push(index);
            else buckets.set(key, [index]);
          }
  );
      }
    }

    let s0 = new Map();
    for (const { bounds: b } of legacyCells) {
      if (b.maxLat < expSouth || b.minLat > expNorth) continue;
      if (wrapsAntimeridian) {
        if (b.maxLng < expWest && b.minLng > expEast) continue;
      } else if (b.maxLng < expWest || b.minLng > expEast) {
        continue;
      }

      const left = toX(b.minLng);
      let right = toX(b.maxLng);
      const worldWidth = 360 * metersPerDegLng;
      if (right < left) right += worldWidth;
      const mark = (i, j) => s0.set(`${i}:${j}`, [i, j]);
      forEachCell(left, toY(b.minLat), right, toY(b.maxLat), mark);
      // A legacy rectangle straddling the origin also covers the first columns.
      if (right >= worldWidth) {
        forEachCell(left - worldWidth, toY(b.minLat), right - worldWidth, toY(b.maxLat), mark);
      }
    }

    // Empty buckets cannot contain a piece within the corridor radius.
    for (const [key, bucket] of buckets) {
      if (s0.has(key)) continue;
      const [i, j] = key.split(':').map(Number);
      const cx = (i + 0.5) * stepM;
      const cy = (j + 0.5) * stepM;
      for (const index of bucket) {
        if (distanceSq(cx, cy, pieces[index]) <= radius * radius) {
          s0.set(key, [i, j]);
          break;
        }
      }
    }

    if (s0.size > FOG_MAX_HOLES) {
      const distSqToCenter = ([i, j]) =>
        ((i + 0.5) * stepM - widthM / 2) ** 2 + ((j + 0.5) * stepM - heightM / 2) ** 2;
      const candidates = Array.from(s0);
      candidates.sort((a, b) => distSqToCenter(a[1]) - distSqToCenter(b[1]));
      s0 = new Map(candidates.slice(0, FOG_MAX_HOLES));
    }

    const longitude = (i) => {
      const lng = expWestRaw + (i * stepM) / metersPerDegLng;
      if (lng > 180) return lng - 360 * Math.ceil((lng - 180) / 360);
      if (lng < -180) return lng + 360 * Math.ceil((-180 - lng) / 360);
      return lng;
    };
    const latitude = (j) => clamp(expSouth + (j * stepM) / metersPerDegLat, -85, 85);
    const s1 = dilate(s0, s0.size);
    const s2 = s1 && dilate(s1, s0.size);
    const outer = s2 ?? s1 ?? s0;
    const nearCells = [];
    const midCells = [];
    for (const [key, [i, j]] of outer) {
      const minLng = longitude(i);
      const maxLng = longitude(i + 1);
      const minLat = latitude(j);
      const maxLat = latitude(j + 1);
      if (maxLng <= minLng || maxLat <= minLat) continue;
      const ring = [
        [minLng, minLat],
        [minLng, maxLat],
        [maxLng, maxLat],
        [maxLng, minLat],
        [minLng, minLat],
      ];
      coordinates.push(ring);
      if (s0.has(key)) continue;
      (s1?.has(key) ? nearCells : midCells).push([i, j]);
    }

    const project = ([x, y]) => [longitude(x), latitude(y)];
    for (const [zone, cells] of [['near', nearCells], ['mid', midCells]]) {
      for (const polygon of window.KankoreCellTracing.traceCellPolygons(cells)) {
        const rings = window.KankoreCellTracing.mapPolygonRings(polygon, project);
        if (!rings) continue;
        result.features.push({
          type: 'Feature',
          properties: { zone },
          geometry: { type: 'Polygon', coordinates: rings },
        });
      }
    }
    return result;
  }

  // Geohash variant from fogGeometry.ts
  const FOG_VIEWPORT_MARGIN_RATIO = 0.5;
  const FOG_VIEWPORT_DEBOUNCE_MS = 300;
  const FOG_MIN_LAT = -85;
  const FOG_MAX_LAT = 85;
  const FOG_MIN_LNG = -180;
  const FOG_MAX_LNG = 180;

  /**
   * Converts a geohash cell's bounds to an RFC 7946 clockwise interior hole ring.
   */
  function cellBoundsToHoleRing(bounds) {
    const minLat = Math.max(FOG_MIN_LAT, Math.min(FOG_MAX_LAT, bounds.minLat));
    const maxLat = Math.max(FOG_MIN_LAT, Math.min(FOG_MAX_LAT, bounds.maxLat));
    const minLng = Math.max(FOG_MIN_LNG, Math.min(FOG_MAX_LNG, bounds.minLng));
    const maxLng = Math.max(FOG_MIN_LNG, Math.min(FOG_MAX_LNG, bounds.maxLng));

    if (maxLat <= minLat || maxLng <= minLng) return null;

    return [
      [minLng, minLat],
      [minLng, maxLat],
      [maxLng, maxLat],
      [maxLng, minLat],
      [minLng, minLat],
    ];
  }

  function buildFogGeoJson(
    decodedVisitedCells,
    viewportBounds,
    fallbackCenter
  ) {
    // Compute viewport center and expanded viewport bounds (+50% margin on each side).
    let centerLng = fallbackCenter[0];
    let centerLat = fallbackCenter[1];
    let expSouth = FOG_MIN_LAT;
    let expNorth = FOG_MAX_LAT;
    let expWest = FOG_MIN_LNG;
    let expEast = FOG_MAX_LNG;
    let wrapsAntimeridian = false;

    if (viewportBounds) {
      const [west, south, east, north] = viewportBounds;
      const latSpan = Math.max(0.001, north - south);
      const latMargin = latSpan * FOG_VIEWPORT_MARGIN_RATIO;
      expSouth = Math.max(FOG_MIN_LAT, south - latMargin);
      expNorth = Math.min(FOG_MAX_LAT, north + latMargin);
      centerLat = (south + north) / 2;

      if (east >= west) {
        const lngSpan = Math.max(0.001, east - west);
        const lngMargin = lngSpan * FOG_VIEWPORT_MARGIN_RATIO;
        expWest = Math.max(FOG_MIN_LNG, west - lngMargin);
        expEast = Math.min(FOG_MAX_LNG, east + lngMargin);
        centerLng = (west + east) / 2;
      } else {
        wrapsAntimeridian = true;
        const lngSpan = Math.max(0.001, 360 - (west - east));
        const lngMargin = lngSpan * FOG_VIEWPORT_MARGIN_RATIO;
        expWest = Math.max(FOG_MIN_LNG, west - lngMargin);
        expEast = Math.min(FOG_MAX_LNG, east + lngMargin);
        const rawCenter = west + lngSpan / 2;
        centerLng = rawCenter > 180 ? rawCenter - 360 : rawCenter;
      }
    }

    const cosLat = Math.max(0.1, Math.cos((centerLat * Math.PI) / 180));
    const distSqToCenter = (item) => {
      const dLat = item.centerLat - centerLat;
      let dLng = item.centerLng - centerLng;
      if (dLng > 180) dLng -= 360;
      else if (dLng < -180) dLng += 360;
      const scaledDLng = dLng * cosLat;
      return dLat * dLat + scaledDLng * scaledDLng;
    };

    const candidates = [];
    for (const item of decodedVisitedCells) {
      if (viewportBounds) {
        const b = item.bounds;
        if (b.maxLat < expSouth || b.minLat > expNorth) continue;
        if (wrapsAntimeridian) {
          const inWestBand = b.maxLng >= expWest;
          const inEastBand = b.minLng <= expEast;
          if (!inWestBand && !inEastBand) continue;
        } else if (b.maxLng < expWest || b.minLng > expEast) {
          continue;
        }
      }
      candidates.push(item);
    }

    if (candidates.length > FOG_MAX_HOLES) {
      candidates.sort((a, b) => distSqToCenter(a) - distSqToCenter(b));
      candidates.length = FOG_MAX_HOLES;
    }

    const coordinates = [WORLD_RING];
    const result = {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { zone: 'far' },
        geometry: { type: 'Polygon', coordinates },
      }],
    };
    const first = candidates[0]?.bounds;
    if (!first) return result;

    const spanLng = first.maxLng - first.minLng;
    const spanLat = first.maxLat - first.minLat;
    const key = (rect) => {
      const lng = (rect.minLng + rect.maxLng) / 2;
      const lat = (rect.minLat + rect.maxLat) / 2;
      return `${Math.round(lng / spanLng)}:${Math.round(lat / spanLat)}`;
    };

    const s0 = new Map();
    for (const { bounds } of candidates) s0.set(key(bounds), bounds);

    function dilate(input) {
      const output = new Map(input);
      for (const rect of input.values()) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            if (!dx && !dy) continue;
            const neighbor = {
              minLng: rect.minLng + dx * spanLng,
              maxLng: rect.maxLng + dx * spanLng,
              minLat: rect.minLat + dy * spanLat,
              maxLat: rect.maxLat + dy * spanLat,
            };
            output.set(key(neighbor), neighbor);
            // Holes plus all bands. The count can only grow during dilation.
            if (output.size + (output.size - s0.size) > FOG_MAX_FEATURES) return null;
          }
        }
      }
      return output;
    }

    const s1 = dilate(s0);
    const s2 = s1 && dilate(s1);
    const outer = s2 ?? s1 ?? s0;
    const nearCells = [];
    const midCells = [];
    for (const [id, rect] of outer) {
      const ring = cellBoundsToHoleRing(rect);
      if (!ring) continue;
      coordinates.push(ring);
      if (s0.has(id)) continue;
      const [ix, iy] = id.split(':').map(Number);
      (s1?.has(id) ? nearCells : midCells).push([ix, iy]);
    }

    const [id0, rect0] = s0.entries().next().value;
    const [ix0, iy0] = id0.split(':').map(Number);
    const project = ([x, y]) => [
      Math.max(-180, Math.min(180, rect0.minLng + (x - ix0) * spanLng)),
      Math.max(-85, Math.min(85, rect0.minLat + (y - iy0) * spanLat)),
    ];
    for (const [zone, cells] of [['near', nearCells], ['mid', midCells]]) {
      for (const polygon of window.KankoreCellTracing.traceCellPolygons(cells)) {
        const rings = window.KankoreCellTracing.mapPolygonRings(polygon, project);
        if (!rings) continue;
        result.features.push({
          type: 'Feature',
          properties: { zone },
          geometry: { type: 'Polygon', coordinates: rings },
        });
      }
    }
    return result;
  }

  function readLocal(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function distanceMeters([lng, lat], [nextLng, nextLat]) {
    const rad = Math.PI / 180;
    const a = Math.sin((nextLat - lat) * rad / 2) ** 2 +
      Math.cos(lat * rad) * Math.cos(nextLat * rad) * Math.sin((nextLng - lng) * rad / 2) ** 2;
    return 2 * 6371000 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function loadSegments() {
    const trail = readLocal('kankore_trail');
    if (!Array.isArray(trail)) return [];
    const points = trail.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    const line = [];
    points.forEach(([lat, lng], i) => {
      const point = [lng, lat];
      if (line.length && i < points.length - 1 && distanceMeters(line[line.length - 1], point) < 10) return;
      line.push(point);
    });
    return line.length ? [line] : [];
  }

  async function loadFogData() {
    const hashes = new Set();
    try {
      const response = await fetch('api/footprint_summary.php', { credentials: 'include', cache: 'no-store' });
      const summary = await response.json();
      if (Array.isArray(summary?.cells)) {
        for (const item of summary.cells) {
          if (typeof item?.cell === 'string') hashes.add(item.cell);
        }
      }
    } catch {
      // Offline or signed out. Local visits still open the fog.
    }
    const local = readLocal('kankore_footprint_state');
    for (const cell of Object.keys(local?.cells || {})) hashes.add(cell);
    const cells = [];
    for (const cell of hashes) {
      const bounds = decodeGeohashBounds(cell);
      if (!bounds) continue;
      cells.push({
        cell, bounds,
        centerLat: (bounds.minLat + bounds.maxLat) / 2,
        centerLng: (bounds.minLng + bounds.maxLng) / 2
      });
    }
    return { cells, segments: loadSegments() };
  }

  function viewportBounds(leafletMap) {
    const b = leafletMap.getBounds();
    return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  }

  function debounceViewport(render) {
    let timer;
    return () => {
      clearTimeout(timer);
      timer = setTimeout(render, FOG_VIEWPORT_DEBOUNCE_MS);
    };
  }

  function leafletStyle(feature) {
    return { fillColor: FOG_COLOR, fillOpacity: OPACITY[feature.properties.zone], stroke: false };
  }

  function syncGL(gl, data, suffix) {
    const id = 'kankore-fog-source' + suffix;
    const source = gl.getSource(id);
    if (source) source.setData(data);
    else gl.addSource(id, { type: 'geojson', data });
    const before = gl.getLayer(BELOW_LAYER_ID) ? BELOW_LAYER_ID : undefined;
    for (const [zone, opacity] of Object.entries(OPACITY)) {
      const layerId = 'kankore-fog-fill' + (zone === 'far' ? '' : '-' + zone) + suffix;
      if (gl.getLayer(layerId)) continue;
      gl.addLayer({
        id: layerId, type: 'fill', source: id,
        filter: ['==', ['get', 'zone'], zone],
        paint: { 'fill-color': FOG_COLOR, 'fill-opacity': opacity, 'fill-antialias': false }
      }, before);
    }
  }

  function init(leafletMap) {
    let visits = { cells: [], segments: [] };
    let data, gl, layer;
    let request = 0;

    function sync3D() {
      const map3D = window.__kuroMap3D?.getMap();
      if (map3D?.isStyleLoaded()) syncGL(map3D, data, '-3d');
    }

    function render() {
      const center = leafletMap.getCenter();
      data = buildCorridorFogGeoJson(visits.segments, visits.cells, viewportBounds(leafletMap), [center.lng, center.lat]);
      if (layer) layer.clearLayers().addData(data);
      if (gl) gl.getSource('kankore-fog-source')?.setData(data);
      sync3D();
    }

    async function reload() {
      const current = ++request;
      const next = await loadFogData();
      if (current !== request) return;
      visits = next;
      render();
    }

    function connect(attempt = 0) {
      const base = window.KankoreBaseMap;
      if (base?.isFallback()) {
        const pane = leafletMap.createPane('kankore-fog');
        pane.style.zIndex = '250';
        pane.style.pointerEvents = 'none';
        layer = L.geoJSON(data, { pane: 'kankore-fog', style: leafletStyle, interactive: false }).addTo(leafletMap);
        return;
      }
      const candidate = base?.getGLMap();
      if (candidate) {
        gl = candidate;
        const restore = () => syncGL(candidate, data, '');
        candidate.on('style.load', restore);
        if (candidate.isStyleLoaded()) restore();
        else candidate.once('idle', restore);
        // The base can still time out before its first load.
        candidate.once('remove', () => {
          gl = null;
          if (base.isFallback()) connect();
        });
      } else if (attempt < 60) {
        setTimeout(() => connect(attempt + 1), 500);
      }
    }

    render();
    connect();
    leafletMap.on('moveend zoomend', debounceViewport(render));
    document.addEventListener('kankore-footprint-updated', reload);
    reload();
    setInterval(sync3D, 2000);
  }

  window.KankoreFog = {
    FOG_COLOR, OPACITY, CORRIDOR_RADIUS_M, BELOW_LAYER_ID,
    decodeGeohashBounds, encodeGeohash, buildCorridorFogGeoJson, buildFogGeoJson,
    loadFogData, viewportBounds, debounceViewport, leafletStyle
  };

  function bind() {
    if (typeof map === 'undefined' || !map?.whenReady) return setTimeout(bind, 500);
    map.whenReady(() => init(map));
  }

  if (window.L && document.getElementById('map')) bind();
})();
