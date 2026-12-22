import assert from 'node:assert/strict';
import { test } from 'node:test';

import { trackLineColorForBlend as color } from '../app/src/components/map/timePalette.ts';

function luminance(hex: string) {
  const [r, g, b] = hex.slice(1).match(/../g)!.map(pair => {
    const v = parseInt(pair, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('track color brightens at dusk and night', () => {
  const day = color({ warmth: 0, darkness: 0 });
  const dusk = color({ warmth: 1, darkness: 0 });
  const night = color({ warmth: 0, darkness: 1 });
  assert.equal(day, '#15803D');
  assert.ok(luminance(night) > luminance(day));
  assert.ok(luminance(dusk) > luminance(day));
  assert.notEqual(dusk, night);
  for (let i = 1; i < 10; i++) {
    assert.match(color({ warmth: i / 10, darkness: 1 - i / 10 }), /^#[a-f0-9]{6}$/i);
  }
});
