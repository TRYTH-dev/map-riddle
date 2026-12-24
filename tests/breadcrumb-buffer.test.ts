// Run with `node --test tests/breadcrumb-buffer.test.ts` from the repo root (Node >= 22.18).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  appendBreadcrumb,
  type BreadcrumbEntry,
  parseBreadcrumbs,
  serializeBreadcrumbs,
} from '../app/src/lib/breadcrumb-buffer.ts';

const first = { at: 1, name: 'app.launch' };
const second = { at: 2, name: 'quiz.start' };
const many = Array.from({ length: 205 }, (_, i) => ({ at: i + 1, name: 'map2d.camera.zoom' }));

test('append preserves order and leaves the original array unchanged', () => {
  const original = [first];
  const next = appendBreadcrumb(original, second);
  assert.notStrictEqual(next, original);
  assert.deepEqual(original, [first]);
  assert.deepEqual(next, [first, second]);
});

test('explicit capacity drops the oldest entry', () => {
  assert.deepEqual(appendBreadcrumb([first], second, 1), [second]);
});

test('default capacity keeps the newest 200 entries', () => {
  let entries: BreadcrumbEntry[] = [];
  for (const entry of many) entries = appendBreadcrumb(entries, entry);
  assert.equal(entries.length, 200);
  assert.deepEqual(entries[0], many[5]);
});

test('invalid entries preserve the array reference', () => {
  const original = [first];
  for (const entry of [
    { at: NaN, name: 'app.launch' },
    { at: 1, name: '' },
    { at: 1, name: '   ' },
    { at: 1, name: 42 },
  ]) {
    assert.strictEqual(appendBreadcrumb(original, entry as BreadcrumbEntry), original);
  }
});

test('names are trimmed before truncation to 64 characters', () => {
  assert.deepEqual(appendBreadcrumb([], { at: 1, name: '  ' + 'x'.repeat(65) }), [
    { at: 1, name: 'x'.repeat(64) },
  ]);
});

test('serialization round trips', () => {
  assert.deepEqual(parseBreadcrumbs(serializeBreadcrumbs([first, second])), [first, second]);
});

test('missing, malformed and non-array payloads produce empty arrays', () => {
  for (const raw of [null, undefined, 'not json', '{}']) assert.deepEqual(parseBreadcrumbs(raw), []);
});

test('parse filters invalid entries before applying capacity and strips extra fields', () => {
  const mixed = [first, null, 42, {}, { at: '1', name: 'x' }, { ...second, name: ' quiz.start ', extra: true }];
  assert.deepEqual(parseBreadcrumbs(JSON.stringify(mixed)), [first, second]);
  assert.deepEqual(parseBreadcrumbs(JSON.stringify([...many, null, {}])), many.slice(5));
});
