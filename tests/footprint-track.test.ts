// Run with `node --test tests/footprint-track.test.ts` from the repo root (Node >= 22.18).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  distanceMeters,
  processTrackPoints,
  removeSpikePoints,
  smoothTrackPoints,
} from '../app/src/lib/footprint-track.ts';

const baseLat = 34.69;
const degreesPerMeter = 180 / (Math.PI * 6371000);

function point(east: number, north = 0) {
  return {
    lat: baseLat + north * degreesPerMeter,
    lng: 135.19 + east * degreesPerMeter / Math.cos(baseLat * Math.PI / 180),
  };
}

test('a noisy walk loses the sideways spike and has less lateral deviation', () => {
  const input = [1, -2, 3, -1, 2, -3, 1, -2, 2, -1].map((north, id) => ({
    ...point(id * 10, north),
    id,
  }));
  const spike = { ...point(45, 80), id: 10 };
  input.splice(5, 0, spike);
  const output = processTrackPoints(input);
  const deviation = (points: typeof input) =>
    Math.max(...points.map((p) => distanceMeters(p, { lat: baseLat, lng: p.lng })));
  assert.equal(output.length, input.length - 1);
  assert.deepEqual(output.map((p) => p.id), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(deviation(output) < deviation(input));
});

test('fast straight movement is preserved', () => {
  const input = Array.from({ length: 6 }, (_, i) => point(i * 500));
  assert.deepEqual(removeSpikePoints(input), input);
});

test('an out-and-back keeps both coincident endpoints', () => {
  const a = point(0);
  const c = point(0);
  const output = removeSpikePoints([a, point(100), c]);
  assert.deepEqual(output, [a, c]);
  assert.equal(output[0], a);
  assert.equal(output[1], c);
});

test('a later pass removes a spike exposed by the first pass', () => {
  const a = point(0);
  const d = point(0);
  assert.deepEqual(removeSpikePoints([a, point(50), point(100), d]), [a, d]);
});

test('smoothing weights the middle point twice and retains endpoints', () => {
  const a = point(0, 1);
  const b = point(10, 4);
  const c = point(30, 2);
  const output = smoothTrackPoints([a, b, c]);
  assert.equal(output[0], a);
  assert.equal(output[2], c);
  for (const key of ['lat', 'lng'] as const) {
    const expected = (a[key] + 2 * b[key] + c[key]) / 4;
    assert.ok(Math.abs(output[1][key] - expected) < 1e-12);
  }
});

test('short tracks return shallow copies', () => {
  for (const input of [[], [point(0)], [point(0), point(10)]]) {
    for (const transform of [removeSpikePoints, smoothTrackPoints, processTrackPoints]) {
      const output = transform(input);
      assert.notEqual(output, input);
      assert.deepEqual(output, input);
      input.forEach((p, i) => assert.equal(output[i], p));
    }
  }
});

test('processing leaves the original array and points unchanged', () => {
  const input = [point(0), point(10, 2), point(15, 80), point(20)];
  const snapshot = structuredClone(input);
  processTrackPoints(input);
  assert.deepEqual(input, snapshot);
});
