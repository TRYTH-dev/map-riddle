(function () {
  'use strict';

  // Mirrors sunTimes, brightnessModel and timePalette in app/src/components/map.
  const rad = Math.PI / 180;

  function sunTimes(date, lat, lng) {
    if (!Number.isFinite(date.getTime()) || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
      return null;
    }

    // Use UTC for calendar arithmetic so daylight saving cannot shift the day index.
    const year = date.getFullYear();
    const midnight = Date.UTC(year, date.getMonth(), date.getDate());
    const start = Date.UTC(year, 0, 1);
    const gamma = 2 * Math.PI * (midnight - start) / (Date.UTC(year + 1, 0, 1) - start);
    const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma)
      - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma)
      - 0.040849 * Math.sin(2 * gamma));
    const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
      - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
      - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
    const cosine = (Math.cos(90.833 * rad) - Math.sin(lat * rad) * Math.sin(declination))
      / (Math.cos(lat * rad) * Math.cos(declination));
    if (!Number.isFinite(cosine) || Math.abs(cosine) > 1) return null;

    const noon = 720 - 4 * lng - equation;
    const halfDay = 4 * Math.acos(cosine) / rad;
    return {
      sunrise: new Date(midnight + (noon - halfDay) * 60_000),
      sunset: new Date(midnight + (noon + halfDay) * 60_000),
    };
  }

  function ramp(value, start, end) {
    const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
  }

  function timeBlendAt(date, coords) {
    const sun = coords && sunTimes(date, coords.lat, coords.lng);
    if (sun) {
      const dawn = (date.getTime() - sun.sunrise.getTime()) / 60_000;
      const dusk = (date.getTime() - sun.sunset.getTime()) / 60_000;
      return {
        warmth: dusk > 70 ? 0 : ramp(dusk, -30, 10),
        darkness: Math.max(1 - ramp(dawn, -30, 30), ramp(dusk, 40, 70)),
      };
    }

    const minute = date.getHours() * 60 + date.getMinutes()
      + date.getSeconds() / 60 + date.getMilliseconds() / 60_000;
    return {
      warmth: minute > 1170 ? 0 : ramp(minute, 990, 1050),
      darkness: 1 - ramp(minute, 330, 390) + ramp(minute, 1110, 1170),
    };
  }

  const targets = {
    default: {
      efede1: ['f2dfba', '131b2e'],
      c4dcae: ['bccb96', '1e2e26'],
      aecf9c: ['a9bf85', '24382c'],
      e4f1d7: ['d9e2b8', '2a4034'],
      f4f0e4: ['f0deb6', '182238'],
      e9e2ce: ['ead9ae', '1a2438'],
      ffddee: ['f5d9c0', '33222e'],
      dee3cd: ['dce0bc', '1c2833'],
      e0ecec: ['e8e4d2', '26343e'],
      f7efc3: ['f7e3a1', '2e2c1e'],
      a9c7d1: ['9fb4bc', '0f2c40'],
      '22384a': ['24344c', '2c3e55'],
      cfc7b0: ['d8bc96', '2e3c55'],
      ffffff: ['fff3dc', '8fa1b5'],
      f6eccb: ['f7e7bc', '7a6c4a'],
      efd9a0: ['f0be78', '9a8657'],
      '33566b': ['2e4a63', '527a9e'],
      '8a94a0': ['8b8b84', '5e7185'],
      '9aa5ad': ['a3a094', '4a5a72'],
      dcd4c2: ['e3cfa8', '26334c'],
      c6bba2: ['d3be96', '33445f'],
      b4c4ce: ['c9bba6', '31435f'],
      b8c3d1: ['c4bba9', '2e405c'],
    },
    'label-text': { '22384a': ['26303f', 'd9dee8'] },
    'label-halo': { efede1: ['f2dfba', '131b2e'] },
  };

  const fallback = {
    default: ['ff9a3c', 0.12, '0b1026', 0.6],
    'label-text': ['ff9a3c', 0.08, 'd9dee8', 0.75],
    'label-halo': ['f2dfba', 0.25, '0b1026', 0.7],
  };

  function rgb(hex) {
    const n = parseInt(hex, 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }

  function hex(color) {
    return color.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function parseColor(input) {
    const value = input.trim().toLowerCase();
    if (/^#(?:[\da-f]{3}|[\da-f]{6})$/.test(value)) {
      const digits = value.slice(1);
      return { day: rgb(digits.length === 3 ? digits.replace(/./g, '$&$&') : digits) };
    }

    const match = /^rgb(a?)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/.exec(value);
    if (!match || Boolean(match[1]) !== Boolean(match[5])) return null;
    const day = [Number(match[2]), Number(match[3]), Number(match[4])];
    if (day.some((v) => v > 255) || Number(match[5]) > 1) return null;
    return { day, alpha: match[5] };
  }

  function mix(a, b, t) {
    const channel = (i) => a[i] + (b[i] - a[i]) * t;
    return [channel(0), channel(1), channel(2)];
  }

  function resolveTargets(day, context, alpha) {
    const key = hex(day);
    // The bundled translucent fill shares its RGB with the opaque #e9e2ce fill.
    if (context === 'default' && key === 'e9e2ce' && alpha !== undefined) {
      return { evening: rgb('e8d2a8'), night: rgb('1c2840') };
    }
    const pair = targets[context][key];
    if (pair) return { evening: rgb(pair[0]), night: rgb(pair[1]) };
    const [evening, warmth, night, darkness] = fallback[context];
    return { evening: mix(day, rgb(evening), warmth), night: mix(day, rgb(night), darkness) };
  }

  function gradeColor(dayColor, blend, context = 'default') {
    const parsed = parseColor(dayColor);
    if (!parsed) return dayColor;
    const { day, alpha } = parsed;
    const { evening, night } = resolveTargets(day, context, alpha);
    const graded = mix(mix(day, evening, blend.warmth), night, blend.darkness);
    const rounded = [Math.round(graded[0]), Math.round(graded[1]), Math.round(graded[2])];
    return alpha === undefined ? '#' + hex(rounded) : 'rgba(' + rounded.join(', ') + ', ' + alpha + ')';
  }

  function gradeValue(value, blend, context) {
    if (Array.isArray(value)) return value.map((item) => gradeValue(item, blend, context));
    return typeof value === 'string' ? gradeColor(value, blend, context) : value;
  }

  function dimRaster(value, darkness) {
    if (!Array.isArray(value) || value.length < 7 || value.length % 2 !== 1
      || value[0] !== 'interpolate' || !Array.isArray(value[1])
      || !Array.isArray(value[2]) || value[2].length !== 1 || value[2][0] !== 'zoom'
      || !value.slice(3).every((item) => typeof item === 'number')) return;
    for (let i = 4; i < value.length; i += 2) value[i] *= 1 - 0.5 * darkness;
  }

  function gradeStyleColors(style, blend) {
    const copy = JSON.parse(JSON.stringify(style));
    if (!blend.warmth && !blend.darkness) return copy;
    for (const { id, type, paint } of copy.layers ?? []) {
      if (!paint) continue;
      if (id === 'natural_earth' && type === 'raster') {
        dimRaster(paint['raster-opacity'], blend.darkness);
      }
      for (const key of Object.keys(paint)) {
        if (!key.includes('color')) continue;
        const context = key === 'text-color' ? 'label-text'
          : key === 'text-halo-color' ? 'label-halo' : 'default';
        paint[key] = gradeValue(paint[key], blend, context);
      }
    }
    return copy;
  }

  let base = null;
  let provider = () => null;

  async function loadStyle() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('assets/map-styles/kankore-liberty.json', { signal: controller.signal });
      if (!response.ok) return null;
      const style = await response.json();
      if (style?.version !== 8 || !Array.isArray(style.layers) || !style.layers.length
        || style.sources?.openmaptiles?.type !== 'vector') return null;
      base = style;
      return base;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  const ready = loadStyle();

  function currentBlend(coords = provider()) {
    const position = coords?.lat == null || coords.lng == null ? null : {
      lat: Math.round(coords.lat * 100) / 100,
      lng: Math.round(coords.lng * 100) / 100,
    };
    const { warmth, darkness } = timeBlendAt(new Date(), position);
    return { warmth: Math.round(warmth * 8) / 8, darkness: Math.round(darkness * 8) / 8 };
  }

  function onBlendChange(cb) {
    let previous = currentBlend();
    const timer = setInterval(() => {
      const next = currentBlend();
      if (next.warmth === previous.warmth && next.darkness === previous.darkness) return;
      previous = next;
      cb(next);
    }, 60000);
    return () => clearInterval(timer);
  }

  window.KankoreCustomStyle = {
    ready: () => ready,
    getGradedStyle: coords => base && gradeStyleColors(base, currentBlend(coords)),
    gradeColorFor: (color, coords) => gradeColor(color, currentBlend(coords)),
    currentBlend,
    onBlendChange,
    setCoordsProvider(fn) { provider = fn || (() => null); },
  };
})();
