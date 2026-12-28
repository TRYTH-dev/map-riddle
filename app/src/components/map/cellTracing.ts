type Point = [number, number];

export interface TracedPolygon {
  /** Closed counterclockwise ring (positive signed area). */
  outer: Point[];
  /** Closed clockwise rings (negative signed area). */
  holes: Point[][];
}

const key = (x: number, y: number) => `${x}:${y}`;
const compare = ([x, y]: Point, [u, v]: Point) => y - v || x - u;

// East, north, west, south. Adding one turns left.
const steps: Point[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export function traceCellPolygons(cells: Iterable<readonly [number, number]>): TracedPolygon[] {
  const remaining = new Map<string, Point>();
  for (const [x, y] of cells) remaining.set(key(x, y), [x, y]);

  const polygons: TracedPolygon[] = [];
  for (const [id, seed] of remaining) {
    // Isolate each edge-connected component so diagonal neighbors never share edges
    // in the stitching map. Each component has one exterior and owns all its holes.
    const component = new Set([id]);
    const stack = [seed];
    remaining.delete(id);
    const outgoing = new Map<string, Map<number, Point>>();

    while (stack.length) {
      const [x, y] = stack.pop()!;
      const corners: Point[] = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
      for (let dir = 0; dir < 4; dir++) {
        // The neighbor across this counterclockwise edge lies to its right.
        const [dx, dy] = steps[(dir + 3) % 4];
        const neighbor = key(x + dx, y + dy);
        if (component.has(neighbor)) continue;
        const cell = remaining.get(neighbor);
        if (cell) {
          remaining.delete(neighbor);
          component.add(neighbor);
          stack.push(cell);
          continue;
        }
        const start = corners[dir];
        const vertex = key(...start);
        let edges = outgoing.get(vertex);
        if (!edges) outgoing.set(vertex, edges = new Map());
        edges.set(dir, start);
      }
    }

    const holes: Point[][] = [];
    let outer: Point[] = [];
    for (const edges of outgoing.values()) {
      for (const [initial, start] of edges) {
        let point = start;
        let dir = initial;
        let smallest = 0;
        let area = 0;
        const ring: Point[] = [];
        do {
          if (compare(point, ring[smallest] ?? start) < 0) smallest = ring.length;
          ring.push(point);
          outgoing.get(key(...point))!.delete(dir);
          const [dx, dy] = steps[dir];
          area += (point[0] - start[0]) * dy;
          point = [point[0] + dx, point[1] + dy];
          const next = outgoing.get(key(...point))!;
          // At a pinch, turn right to keep the two empty regions separate.
          const right = (dir + 3) % 4;
          if (next.has(right)) dir = right;
          else if (!next.has(dir)) dir = (dir + 1) % 4;
        } while (compare(point, start) !== 0);

        const closed = ring.slice(smallest).concat(ring.slice(0, smallest));
        closed.push(closed[0]);
        if (area > 0) outer = closed;
        else holes.push(closed);
      }
    }
    holes.sort((a, b) => compare(a[0], b[0]));
    polygons.push({ outer, holes });
  }
  return polygons.sort((a, b) => compare(a.outer[0], b.outer[0]));
}

/** Project the rings and discard polygons flattened by coordinate clamping. */
export function mapPolygonRings(polygon: TracedPolygon, project: (point: Point) => Point) {
  const outer = polygon.outer.map(project);
  const [x, y] = outer[0];
  if (!outer.some(([lng]) => lng !== x) || !outer.some(([, lat]) => lat !== y)) return null;
  return [outer, ...polygon.holes.map(hole => hole.map(project))];
}
