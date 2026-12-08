// Drawing helpers for the house (its plan is world/house.ts).
import type { Point } from '../core/types';

export { house, type Floor, type HouseLook } from '../world/house';

/** Adds `outline` (scaled by `scale`, moved by dx, dy) to the current path, corners rounded. No beginPath, so calls can be unioned into one fill. */
export function addFloorPath(c: CanvasRenderingContext2D, outline: Point[], corner: number, dx = 0, dy = 0, scale = 1): void {
  const n = outline.length;
  const at = (i: number) => {
    const p = outline[(i + n) % n];
    return { x: p.x * scale + dx, y: p.y * scale + dy };
  };
  const d = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const s0 = at(-1);
  const s1 = at(0);
  c.moveTo((s0.x + s1.x) / 2, (s0.y + s1.y) / 2);
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = at(i + 1);
    c.arcTo(a.x, a.y, b.x, b.y, Math.min(corner * scale, 0.45 * Math.min(d(at(i - 1), a), d(a, b))));
  }
  c.closePath();
}

/**
 * Fills `outline` swept along (vx, vy) as one shape: every stamp goes into one path, all wound
 * the same way, so the union fills once (no darker overlaps with translucent colours).
 */
export function fillSweep(c: CanvasRenderingContext2D, outline: Point[], corner: number, vx: number, vy: number, step = 0.02): void {
  const n = Math.max(1, Math.ceil(Math.hypot(vx, vy) / step));
  c.beginPath();
  for (let i = 0; i <= n; i++) addFloorPath(c, outline, corner, (vx * i) / n, (vy * i) / n);
  c.fill();
}
