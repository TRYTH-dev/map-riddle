// Run with node --test tests/time-brightness.test.ts (JST).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

import { sunTimes } from '../app/src/components/map/sunTimes.ts';
import { gradeColor, gradeStyleColors } from '../app/src/components/map/timePalette.ts';

// Resolve Metro's extensionless imports and bundled JSON under Node.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './sunTimes' || specifier === '../../constants/map') {
      return next(specifier + '.ts', context);
    }
    if (specifier.endsWith('kankore-liberty.json')) {
      return { ...next(specifier, context), importAttributes: { type: 'json' } };
    }
    return next(specifier, context);
  },
});
const { timeBlendAt, tintForBlend, brightnessAt } = await import('../app/src/components/map/brightnessModel.ts');
hooks.deregister();

const kobe = { lat: 34.69, lng: 135.19 };
const winter = new Date(2026, 11, 22);
const day = { warmth: 0, darkness: 0 };
const evening = { warmth: 1, darkness: 0 };
const night = { warmth: 0, darkness: 1 };

test('Kobe solstice sunrise and sunset fall in local time windows', () => {
  function check(date: Date, rise: number, set: number) {
    const sun = sunTimes(date, kobe.lat, kobe.lng);
    assert.ok(sun);
    for (const [time, expected] of [[sun.sunrise, rise], [sun.sunset, set]] as const) {
      assert.equal(time.toDateString(), date.toDateString());
      assert.ok(Math.abs(time.getHours() * 60 + time.getMinutes() - expected) <= 20);
    }
  }
  check(winter, 7 * 60, 17 * 60);
  check(new Date(2026, 5, 21), 4 * 60 + 35, 19 * 60 + 10);
});

test('solar blend follows sunrise and sunset', () => {
  const sun = sunTimes(winter, kobe.lat, kobe.lng);
  assert.ok(sun);
  const noon = new Date((sun.sunrise.getTime() + sun.sunset.getTime()) / 2);
  assert.deepEqual(timeBlendAt(noon, kobe), day);
  assert.equal(timeBlendAt(new Date(2026, 11, 22, 23), kobe).darkness, 1);
  const dusk = new Date(sun.sunset.getTime() + 55 * 60_000);
  assert.deepEqual(timeBlendAt(dusk, kobe), { warmth: 1, darkness: 0.5 });
});

test('fixed stops and tint strengths also cover polar fallback', () => {
  const at = (hour: number) => new Date(2026, 11, 22, hour);
  assert.equal(sunTimes(winter, 91, 0), null);
  assert.equal(sunTimes(winter, 89, 0), null);
  assert.deepEqual(timeBlendAt(at(18), { lat: 89, lng: 0 }), evening);
  assert.deepEqual(timeBlendAt(at(12), null), day);
  assert.deepEqual(timeBlendAt(at(18), null), evening);
  assert.equal(timeBlendAt(at(23), null).darkness, 1);
  assert.deepEqual(brightnessAt(at(18)), { color: '#ff9a3c', opacity: 0.16 });
  assert.equal(tintForBlend(evening, 'reduced').opacity, 0.08);
  assert.equal(tintForBlend(night, 'reduced').opacity, 0.14);
});

test('grading normalizes RGB, respects context and preserves alpha', () => {
  assert.equal(gradeColor('#EFEDE1', day), '#efede1');
  assert.equal(gradeColor('#EFEDE1', evening), '#f2dfba');
  assert.equal(gradeColor('#EFEDE1', night), '#131b2e');
  assert.equal(gradeColor('#22384A', night, 'label-text'), '#d9dee8');
  assert.equal(gradeColor('rgba(174,207,156,0.7)', night), 'rgba(36, 56, 44, 0.7)');
  for (const color of ['#fde', '#FFDDEE', 'rgb(255, 221, 238)']) {
    assert.equal(gradeColor(color, night), '#33222e');
  }
});

test('style grading preserves structure and only scales raster outputs', () => {
  const style = { layers: [
    { id: 'labels', type: 'symbol', paint: {
      'text-color': ['case', true, '#22384A', '#22384A'],
      'text-halo-color': '#EFEDE1',
      'text-opacity': 0.9,
    } },
    { id: 'natural_earth', type: 'raster', paint: {
      'raster-opacity': ['interpolate', ['linear'], ['zoom'], 2, 1, 6, 0.2],
    } },
  ] };
  const original = structuredClone(style);
  assert.equal(gradeStyleColors(style, day), style);
  const graded = gradeStyleColors(style, night);
  assert.deepEqual(style, original);
  assert.deepEqual(graded.layers.map(({ id, type }) => [id, type]),
    [['labels', 'symbol'], ['natural_earth', 'raster']]);
  assert.deepEqual(graded.layers[0].paint, {
    'text-color': ['case', true, '#d9dee8', '#d9dee8'],
    'text-halo-color': '#131b2e',
    'text-opacity': 0.9,
  });
  assert.deepEqual(graded.layers[1].paint['raster-opacity'],
    ['interpolate', ['linear'], ['zoom'], 2, 0.5, 6, 0.1]);
});
