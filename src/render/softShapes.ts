import type { Point } from '../core/types';

/** Adds a closed polygon to `path` with every corner rounded to radius `R` (smaller on short sides, unless `clamp` is off and the caller has sized them). `R` may be a function of the corner's index. */
export function addRoundedPolygon(path: Path2D, points: Point[], R: number | ((i: number) => number), clamp = true): void {
  const n = points.length;
  if (n < 3) return;
  const d = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const s0 = points[n - 1];
  const s1 = points[0];
  path.moveTo((s0.x + s1.x) / 2, (s0.y + s1.y) / 2);
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const prev = points[(i - 1 + n) % n];
    path.arcTo(a.x, a.y, b.x, b.y, (r => (clamp ? Math.min(r, 0.45 * Math.min(d(prev, a), d(a, b))) : r))(typeof R === 'number' ? R : R(i)));
  }
  path.closePath();
}
