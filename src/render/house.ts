// Drawing helpers for the house (its plan is world/house.ts).
import { S } from '../core/state';
import type { Point } from '../core/types';
import type { HouseLook } from '../world/house';

export { house, type Floor, type HouseLook } from '../world/house';

/** Half as wide as the widest enemy: how far to each side of the road's middle they reach. */
const DOOR = 0.3;
/**
 * The house's front where the road runs in: the footprint's edge left and right of the road's middle (one edge twice
 * where the front is flat), each as a point on it and its normal, out from the house.
 */
export function front(look: HouseLook): { x: number; y: number; nx: number; ny: number }[] {
  const to = S.road[1] ?? { x: 0, y: 1 };
  const l = Math.hypot(to.x, to.y) || 1;
  const d = { x: to.x / l, y: to.y / l };
  const pts = look.ground.outline;
  return [-DOOR, DOOR].map((s) => {
    let far = -Infinity;
    let hit = { x: d.x * look.corner, y: d.y * look.corner, nx: d.x, ny: d.y };
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      // across the road and out along it, as the road sees the edge
      const [sa, sb] = [a, b].map((p) => p.y * d.x - p.x * d.y - s);
      if (sa > 0 === sb > 0) return;
      const k = sa / (sa - sb);
      const x = a.x + (b.x - a.x) * k;
      const y = a.y + (b.y - a.y) * k;
      const out = x * d.x + y * d.y;
      if (out <= far) return;
      far = out;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const n = { x: (b.y - a.y) / len, y: (a.x - b.x) / len };
      const side = n.x * d.x + n.y * d.y < 0 ? -1 : 1;
      hit = { x, y, nx: n.x * side, ny: n.y * side };
    });
    return hit;
  });
}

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
