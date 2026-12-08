// Camera: world (cells) ↔ screen (CSS px). cam.z = pixels per cell.
import { FIT_ZOOM_MAX, ZOOM_MAX, ZOOM_OUT_PAD } from '../config/tuning';
import { S } from '../core/state';
import type { Point } from '../core/types';
import { clamp } from '../core/util';
import { screen } from './canvas';

export interface Cam {
  x: number;
  y: number;
  z: number;
}
export const cam: Cam = { x: 0, y: 0, z: 48 };
let anim: { from: Cam; to: Cam; t: number } | null = null;

const HUD_SPACE = 200; // vertical px kept for HUD and tray

export const toWorld = (sx: number, sy: number): Point => ({
  x: (sx - screen.width / 2) / cam.z + cam.x,
  y: (sy - screen.height / 2) / cam.z + cam.y,
});
export const toScreen = (x: number, y: number): Point => ({
  x: (x - cam.x) * cam.z + screen.width / 2,
  y: (y - cam.y) * cam.z + screen.height / 2,
});

/** Bounding box of road, towers and tunnels. */
function mapBounds() {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  const add = (p: Point) => {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  };
  S.road.forEach(add);
  S.towers.forEach(add);
  for (const t of S.tunnels) t.cells.forEach(add);
  return { x0, x1, y0, y1 };
}

const zoomToShow = (w: number, h: number, pad: number) =>
  Math.min(screen.width / (w + pad * 2), (screen.height - HUD_SPACE) / (h + pad * 2));

/** Furthest zoom-out: the whole map plus ZOOM_OUT_PAD cells on each side, no further. */
export function minZoom(): number {
  const b = mapBounds();
  return clamp(zoomToShow(b.x1 - b.x0, b.y1 - b.y0, ZOOM_OUT_PAD), 1, ZOOM_MAX);
}

/** Camera that fits the whole map. */
export function fitTarget(): Cam {
  const b = mapBounds();
  const z = clamp(zoomToShow(b.x1 - b.x0, b.y1 - b.y0, 2.5), minZoom(), FIT_ZOOM_MAX);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z };
}

export function moveCamera(to: Cam, instant = false): void {
  // already there (within a pixel, and the same zoom): no glide, so what waits on it (the menu) shows at once
  const there = Math.hypot(to.x - cam.x, to.y - cam.y) * cam.z < 1 && Math.abs(to.z - cam.z) < cam.z * 0.005;
  if (instant || there) {
    Object.assign(cam, to);
    anim = null;
  } else anim = { from: { ...cam }, to, t: 0 };
}

/** Whether the camera is still gliding somewhere. */
export const cameraMoving = (): boolean => !!anim;

/** Where the camera is heading (or is, when it isn't moving). */
export const cameraGoal = (): Cam => anim?.to ?? cam;

export const fitCamera = (instant = false): void => moveCamera(fitTarget(), instant);
export const stopCamera = (): void => void (anim = null);

/** Zooms by `factor` keeping screen point (sx, sy) fixed. */
export function zoomAt(sx: number, sy: number, z: number, anchor: Point = toWorld(sx, sy)): void {
  cam.z = clamp(z, minZoom(), ZOOM_MAX);
  cam.x = anchor.x - (sx - screen.width / 2) / cam.z;
  cam.y = anchor.y - (sy - screen.height / 2) / cam.z;
}

export function tickCamera(dt: number): void {
  if (!anim) return;
  anim.t = Math.min(1, anim.t + dt / 0.7);
  const e = 1 - Math.pow(1 - anim.t, 3);
  const { from: a, to: b } = anim;
  cam.x = a.x + (b.x - a.x) * e;
  cam.y = a.y + (b.y - a.y) * e;
  cam.z = a.z + (b.z - a.z) * e;
  if (anim.t >= 1) anim = null;
}
