import type { Point } from '../core/types';
import { clamp } from '../core/util';
import { atan2, hypot } from '../core/dmath';

export interface PathPos extends Point {
  /** Heading in radians, pointing the way the path is walked. */
  angle: number;
}

/** Position `s` cells along a polyline. */
export function pointAlong(points: Point[], s: number): PathPos {
  const n = points.length - 1;
  s = clamp(s, 0, n);
  const i = Math.min(n - 1, Math.floor(s));
  const f = s - i;
  const a = points[i];
  const b = points[i + 1];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: atan2(b.y - a.y, b.x - a.x) };
}

/** Drops points closer than 1e-3 to the previous one; always returns at least two points. */
export function dedupe(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const q = out[out.length - 1];
    if (!q || hypot(q.x - p.x, q.y - p.y) > 1e-3) out.push(p);
  }
  return out.length > 1 ? out : [points[0], { x: points[0].x + 1e-3, y: points[0].y }];
}

/** The polyline widened to half-width `h` (mitred joins, square ends), as one closed polygon. */
export function widen(points: Point[], h: number): Point[] {
  const normal = (a: Point, b: Point): Point => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = hypot(dx, dy) || 1;
    return { x: -dy / l, y: dx / l };
  };
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const n1 = i > 0 ? normal(points[i - 1], points[i]) : null;
    const n2 = i < points.length - 1 ? normal(points[i], points[i + 1]) : null;
    let m = (n1 ?? n2)!;
    let k = h;
    if (n1 && n2) {
      const sx = n1.x + n2.x;
      const sy = n1.y + n2.y;
      const l = hypot(sx, sy) || 1;
      m = { x: sx / l, y: sy / l };
      k = h / Math.max(0.3, m.x * n1.x + m.y * n1.y);
    }
    left.push({ x: points[i].x + m.x * k, y: points[i].y + m.y * k });
    right.push({ x: points[i].x - m.x * k, y: points[i].y - m.y * k });
  }
  return left.concat(right.reverse());
}
