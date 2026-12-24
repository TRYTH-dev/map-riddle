import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === '../../lib/footprint-track' ? specifier + '.ts' : specifier, context);
  },
});
const { buildTimeline, sampleTimeline } = await import('../app/src/components/map/playbackTimeline.ts');
hooks.deregister();

const hour = 3600000;
function point(meters: number, ts: number, segment = 0) {
  return { lat: 0, lng: meters / 111195, ts, segment, bearing: 90 };
}

test('distance determines pace even with uneven recording intervals', () => {
  const track = buildTimeline([point(0, 0), point(100, 9000), point(400, 10000)], 60);
  const [a, b] = track.spans;
  assert.ok(Math.abs(b.duration / a.duration - 3) < 0.03);
  assert.ok(Math.abs(sampleTimeline(track, 60, 15)!.coordinate.lng * 111195 - 100) < 1);
});

const stayed = [
  point(0, 0),
  ...Array.from({ length: 13 }, (_, i) => point(100 + i, 1000 + i * hour / 6)),
  point(412, 2000 + 2 * hour),
];

test('one capped stay spans two real hours across presets', () => {
  for (const total of [30, 60, 180, 600]) {
    const track = buildTimeline(stayed, total);
    const [a, stay, b] = track.spans;
    assert.equal(track.spans.length, 3);
    assert.equal(stay.kind, 'stay');
    assert.equal(stay.duration, 3);
    assert.ok(Math.abs(b.duration / a.duration - 3) < 0.03);
    assert.ok(Math.abs(b.start + b.duration - total) < 1e-9);
    for (const fraction of [0, 0.5, 1]) {
      const p = sampleTimeline(track, total, stay.start + fraction * stay.duration)!;
      assert.equal(p.inGap, false);
      assert.equal(p.datetime.getTime(), 1000 + fraction * 2 * hour);
    }
  }
});

test('today retains both isolated morning and afternoon points', () => {
  const morning = new Date(2026, 5, 1, 8).getTime();
  const afternoon = new Date(2026, 5, 1, 15).getTime();
  const track = buildTimeline([point(100, morning), point(400, afternoon, 1)], 60);
  const start = sampleTimeline(track, 60, 0)!;
  assert.equal(start.datetime.getTime(), morning);
  assert.deepEqual(start.coordinate, { lat: 0, lng: 100 / 111195 });
  assert.equal(sampleTimeline(track, 60, 60)!.datetime.getTime(), afternoon);
  assert.equal(sampleTimeline(track, 60, 30)!.inGap, true);
});

test('a three-hour gap holds the previous coordinate', () => {
  const track = buildTimeline([point(0, 0), point(100, 1000), point(900, 1000 + 3 * hour, 1)], 60);
  const gap = track.spans[1];
  assert.equal(gap.duration, 3);
  const p = sampleTimeline(track, 60, gap.start + 1.5)!;
  assert.equal(p.inGap, true);
  assert.equal(p.coordinate.lng, 100 / 111195);
  assert.equal(p.datetime.getTime(), 1000 + 1.5 * hour);
});

test('empty, singleton and stationary tracks use real time', () => {
  assert.equal(sampleTimeline(buildTimeline([], 60), 60, 30), null);
  const first = point(0, 100);
  assert.equal(sampleTimeline(buildTimeline([first], 60), 60, 30)!.datetime.getTime(), 100);
  const track = buildTimeline([first, point(10, 200), point(0, 500)], 60);
  assert.equal(sampleTimeline(track, 60, 15)!.coordinate.lng, 10 / 111195);
});
