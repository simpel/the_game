import type { Point } from '../core/types';

/** Removes repeated and collinear points from a closed loop. */
export function simplifyLoop(points: Point[]): Point[] {
  const out: Point[] = [];
  const same = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 1e-6;
  for (const p of points) if (!out.length || !same(out[out.length - 1], p)) out.push(p);
  if (out.length > 1 && same(out[0], out[out.length - 1])) out.pop();
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < 1e-6) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

/**
 * Outline loops of the region where `inside(gx, gy)` holds, on a half-cell grid (sample gx sits at x = gx/2).
 * Marching squares: each grid square contributes a polygon (corners inside + edge midpoints), so sides are
 * straight or at 45°. Edges shared by two squares cancel; what remains links up into closed loops.
 */
export function contours(inside: (gx: number, gy: number) => boolean, gx0: number, gx1: number, gy0: number, gy1: number): Point[][] {
  const edges = new Map<string, [Point, Point]>();
  const pk = (p: Point) => Math.round(p.x * 4) + ',' + Math.round(p.y * 4);
  const addEdge = (a: Point, b: Point) => {
    const reverse = pk(b) + '>' + pk(a);
    if (edges.has(reverse)) edges.delete(reverse);
    else edges.set(pk(a) + '>' + pk(b), [a, b]);
  };

  for (let gx = gx0; gx < gx1; gx++)
    for (let gy = gy0; gy < gy1; gy++) {
      const corners: [number, number][] = [[gx, gy], [gx + 1, gy], [gx + 1, gy + 1], [gx, gy + 1]];
      const ins = corners.map(([a, b]) => inside(a, b));
      if (!ins.some(Boolean)) continue;
      const poly: Point[] = [];
      for (let k = 0; k < 4; k++) {
        const [a, b] = corners[k];
        const [a2, b2] = corners[(k + 1) % 4];
        if (ins[k]) poly.push({ x: a / 2, y: b / 2 });
        if (ins[k] !== ins[(k + 1) % 4]) poly.push({ x: (a + a2) / 4, y: (b + b2) / 4 });
      }
      for (let k = 0; k < poly.length; k++) addEdge(poly[k], poly[(k + 1) % poly.length]);
    }

  const from = new Map<string, [Point, Point]>();
  for (const e of edges.values()) from.set(pk(e[0]), e);
  const loops: Point[][] = [];
  while (from.size) {
    const [startKey, first] = from.entries().next().value!;
    from.delete(startKey);
    const loop = [first[0]];
    let cur = first[1];
    for (let guard = 0; guard < 1e5; guard++) {
      const k = pk(cur);
      if (k === startKey) break;
      const next = from.get(k);
      if (!next) break;
      from.delete(k);
      loop.push(cur);
      cur = next[1];
    }
    const simple = simplifyLoop(loop);
    if (simple.length >= 3) loops.push(simple);
  }
  return loops;
}
