// Run with `node --test tests/cell-tracing.test.ts` from the repo root (Node >= 22.18).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { traceCellPolygons } from '../app/src/components/map/cellTracing.ts';

type Point = [number, number];

function square(size: number, offset = 0) {
  const cells: Point[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) cells.push([x + offset, y + offset]);
  }
  return cells;
}

function check(cells: Point[], expected: number[][]) {
  const polygons = traceCellPolygons(cells);
  assert.deepEqual(traceCellPolygons([...cells].reverse()), polygons);
  const areas = polygons.map(({ outer, holes }) =>
    [outer, ...holes].map((ring, index) => {
      assert.deepEqual(ring.at(-1), ring[0]);
      const vertices = ring.slice(0, -1);
      assert.equal(new Set(vertices.map(String)).size, vertices.length);
      let twiceArea = 0;
      for (const [i, [x, y]] of vertices.entries()) {
        const [u, v] = ring[i + 1];
        assert.ok(y > ring[0][1] || (y === ring[0][1] && x >= ring[0][0]));
        twiceArea += x * v - y * u;
      }
      assert.ok(index === 0 ? twiceArea > 0 : twiceArea < 0);
      return twiceArea / 2;
    })
  );
  assert.deepEqual(areas, expected);
  assert.equal(areas.flat().reduce((a, b) => a + b, 0), new Set(cells.map(String)).size);
  return polygons;
}

test('one cell has a closed five-point exterior', () => {
  assert.equal(check([[0, 0]], [[1]])[0].outer.length, 5);
});

test('solid block has no internal boundaries', () => {
  check(square(3), [[9]]);
});

test('missing center creates one clockwise hole', () => {
  check(square(3).filter(([x, y]) => x !== 1 || y !== 1), [[9, -1]]);
});

test('disjoint cells sort by y then x', () => {
  const polygons = check([[-20, 30], [40, -10]], [[1], [1]]);
  assert.deepEqual(polygons[0].outer[0], [40, -10]);
});

test('corner contact does not join cells', () => {
  check([[0, 0], [1, 1]], [[1], [1]]);
});

test('four-by-four donut encloses four cells', () => {
  check(square(4).filter(([x, y]) => x === 0 || y === 0 || x === 3 || y === 3), [[16, -4]]);
});

test('near and mid bands around a single opening', () => {
  check(square(3, 1).filter(([x, y]) => x !== 2 || y !== 2), [[9, -1]]);
  check(square(5).filter(([x, y]) => x === 0 || y === 0 || x === 4 || y === 4), [[25, -9]]);
});

test('staircase and pinched boundaries have simple rings', () => {
  check([[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], [[5]]);
  check(square(3).filter(([x, y]) => x !== y || x === 2), [[8, -1]]);
  check(square(4).filter(([x, y]) => x !== y || x === 0 || x === 3), [[16, -1, -1]]);
});

test('empty input and duplicates', () => {
  assert.deepEqual(check([], []), []);
  assert.deepEqual(check([[0, 0], [0, 0]], [[1]]), check([[0, 0]], [[1]]));
});
