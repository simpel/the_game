// Long cast shadows: every standing thing throws a flat shadow down-right, longer the taller it is.
// Shadows are drawn opaque onto their own layer and laid over the ground in one go, so where two
// overlap they don't darken twice.
import type { Point } from '../core/types';
import { ctx, screen } from './canvas';
import { fillSweep } from './house';

/** Shadow colour and strength over the ground. */
export const SHADOW_COLOR = '#4a3f33';
const ALPHA = 0.13;
/** Direction the light pushes shadows: down-right, 45°. */
export const DIR = { x: Math.SQRT1_2, y: Math.SQRT1_2 };

const layer = document.createElement('canvas');
const sctx = layer.getContext('2d')!;
/** The layer's resolution against the main canvas: at most 2 device pixels per CSS pixel, a faint shadow needs no more. */
const MAX_DPR = 2;

/** Clears the shadow layer and gives it the world transform currently on the main canvas. */
export function beginShadows(): void {
  const k = Math.min(1, MAX_DPR / screen.dpr);
  const w = Math.round(ctx.canvas.width * k);
  const h = Math.round(ctx.canvas.height * k);
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h; // resizing clears it
  } else {
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, w, h);
  }
  const m = ctx.getTransform();
  sctx.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k);
  sctx.fillStyle = SHADOW_COLOR;
}

/** Lays the finished shadow layer over everything drawn so far. */
export function endShadows(): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = ALPHA;
  ctx.drawImage(layer, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

/** Shadow of a convex footprint `outline` standing `height` tall: the footprint swept along the light. */
export function castShadow(outline: Point[], height: number): void {
  const dx = DIR.x * height;
  const dy = DIR.y * height;
  const hull = convexHull([...outline, ...outline.map((p) => ({ x: p.x + dx, y: p.y + dy }))]);
  sctx.beginPath();
  hull.forEach((p, i) => (i ? sctx.lineTo(p.x, p.y) : sctx.moveTo(p.x, p.y)));
  sctx.closePath();
  sctx.fill();
}

/**
 * Shadow of a body with outline `path` (local coordinates, turned by `angle` and scaled by `scale` at (x, y)),
 * for short heights: the outline stamped along the light every few hundredths of a cell, all stamps in one
 * path and one fill (they share a winding, so the union fills once).
 */
const stamp = new DOMMatrix();
export function castPathShadow(
  x: number,
  y: number,
  angle: number,
  scale: number,
  path: Path2D,
  height: number,
  clip?: (c: CanvasRenderingContext2D) => void,
): void {
  const swept = new Path2D();
  const steps = Math.max(2, Math.ceil(height / 0.04));
  stamp.a = stamp.d = Math.cos(angle) * scale;
  stamp.b = Math.sin(angle) * scale;
  stamp.c = -stamp.b;
  for (let i = 0; i <= steps; i++) {
    const d = (height * i) / steps;
    stamp.e = x + DIR.x * d;
    stamp.f = y + DIR.y * d;
    swept.addPath(path, stamp);
  }
  if (!clip) return void sctx.fill(swept);
  sctx.save();
  clip(sctx);
  sctx.fill(swept);
  sctx.restore();
}

/** Shadow of a footprint of any shape (concave too), with rounded corners: swept along the light. */
export function castOutlineShadow(outline: Point[], corner: number, height: number): void {
  fillSweep(sctx, outline, corner, DIR.x * height, DIR.y * height, 0.04);
}

/**
 * Shadow of a ring wall (a stroked outline `width` wide) standing `height` tall: the ring swept along
 * the light as one path, so it fills once. `addPath` adds the outline at an offset.
 */
export function castRingShadow(addPath: (c: CanvasRenderingContext2D, dx: number, dy: number) => void, width: number, height: number): void {
  sctx.save();
  sctx.strokeStyle = SHADOW_COLOR;
  sctx.lineWidth = width;
  sctx.lineJoin = 'round';
  sctx.beginPath();
  for (let d = 0; d <= height; d += 0.02) addPath(sctx, DIR.x * d, DIR.y * d);
  sctx.stroke();
  sctx.restore();
}

/** Andrew's monotone chain. */
function convexHull(pts: Point[]): Point[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Point[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Points around a circle, for footprints. */
export function circlePoints(x: number, y: number, r: number, n = 20): Point[] {
  return Array.from({ length: n }, (_, i) => ({ x: x + Math.cos((i / n) * Math.PI * 2) * r, y: y + Math.sin((i / n) * Math.PI * 2) * r }));
}
