// Canvas gestures: pan, pinch and wheel zoom, taps, and press-and-drag on a placed tower.
import { TAP_PX, ZOOM_MAX } from '../config/tuning';
import { S } from '../core/state';
import type { Point, Tower } from '../core/types';
import { clamp, key } from '../core/util';
import { ring } from '../sim/effects';
import { cam, minZoom, stopCamera, toWorld, zoomAt } from '../render/camera';
import { canvas } from '../render/canvas';
import { removeTower } from '../towers/placement';
import { closePopover, openPopover } from '../ui/popover';
import { view } from '../ui/view';
import { cancelTowerDrag, startTowerDrag } from './drag';
import { enterEdit, overview, syncEdit } from './modes';

type Gesture =
  | { type: 'pan'; sx: number; sy: number; cx: number; cy: number; moved: boolean }
  | { type: 'pinch'; d0: number; z0: number; anchor: Point }
  | { type: 'tower'; tower: Tower; sx: number; sy: number };

const pointers = new Map<number, Point>();
let gesture: Gesture | null = null;

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Nearest tower within a finger's reach of screen point (sx, sy). */
function towerNear(sx: number, sy: number): Tower | null {
  const w = toWorld(sx, sy);
  let hit: Tower | null = null;
  let best = Math.max(0.5, TAP_PX / cam.z);
  for (const t of S.towers) {
    const d = Math.hypot(t.x - w.x, t.y - w.y);
    if (d <= best) {
      best = d;
      hit = t;
    }
  }
  return hit;
}

/** Something to edit (build spot, tower, road) within r cells of w. */
function editableNear(w: Point, r: number): boolean {
  const R = Math.ceil(r);
  for (let dx = -R; dx <= R; dx++)
    for (let dy = -R; dy <= R; dy++) {
      const x = Math.round(w.x) + dx;
      const y = Math.round(w.y) + dy;
      const k = key(x, y);
      if (Math.hypot(x - w.x, y - w.y) <= r && (S.buildSpots.has(k) || S.towerAt.has(k) || S.roadSet.has(k))) return true;
    }
  return false;
}

function tap(sx: number, sy: number): void {
  if (S.phase !== 'play') return;
  const w = toWorld(sx, sy);
  if (view.pick) return closePopover();
  const reach = TAP_PX / cam.z;
  // overview: a tap near the road or a build spot zooms in there to edit
  if (!view.edit) {
    if (editableNear(w, Math.max(1, reach))) enterEdit(w);
    return;
  }
  if (view.mode === 'build' && Math.hypot(w.x, w.y) <= Math.max(0.6, reach) && !S.towerAt.has(key(Math.round(w.x), Math.round(w.y))))
    return openPopover(S.depot);
  const t = towerNear(sx, sy);
  if (!t) return overview(); // edit: a tap on nothing zooms back out
  if (view.mode === 'delete') {
    removeTower(t);
    ring(t.x, t.y, 0.4, 0.1, '#e05a47', 0.3);
  } else openPopover(t);
}

/** Canvas gestures: pan, pinch and wheel zoom, taps, and press-and-drag on a placed tower. */
export function bindPointer(): void {
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stopCamera();
    if (pointers.size === 1) {
      const t = S.phase === 'play' && view.edit && view.mode === 'build' ? towerNear(e.clientX, e.clientY) : null;
      gesture = t
        ? { type: 'tower', tower: t, sx: e.clientX, sy: e.clientY }
        : { type: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
    } else if (pointers.size === 2) {
      cancelTowerDrag();
      const [a, b] = [...pointers.values()];
      const m = mid(a, b);
      gesture = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: cam.z, anchor: toWorld(m.x, m.y) };
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture;
    if (!g) return;
    if (g.type === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const m = mid(a, b);
      zoomAt(m.x, m.y, (g.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0, g.anchor);
    } else if (g.type === 'tower') {
      if (!view.drag && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 8) {
        closePopover();
        startTowerDrag(e, g.tower);
      }
    } else if (g.type === 'pan') {
      const dx = e.clientX - g.sx;
      const dy = e.clientY - g.sy;
      if (!g.moved && Math.hypot(dx, dy) > 8) g.moved = true;
      if (g.moved) {
        cam.x = g.cx - dx / cam.z;
        cam.y = g.cy - dy / cam.z;
      }
    }
  });

  function end(e: PointerEvent, cancel: boolean): void {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    const g = gesture;
    if (g?.type === 'pan' && !g.moved && !cancel && pointers.size === 0) tap(e.clientX, e.clientY);
    if (g?.type === 'tower' && !view.drag && !cancel && pointers.size === 0) {
      if (view.pick === g.tower) closePopover();
      else openPopover(g.tower);
    }
    if (g?.type === 'pinch') syncEdit();
    if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      gesture = { type: 'pan', sx: p.x, sy: p.y, cx: cam.x, cy: cam.y, moved: true };
    } else if (pointers.size === 0) gesture = null;
  }

  canvas.addEventListener('pointerup', (e) => end(e, false));
  canvas.addEventListener('pointercancel', (e) => end(e, true));
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      stopCamera();
      zoomAt(e.clientX, e.clientY, clamp(cam.z * Math.exp(-e.deltaY * 0.0015), minZoom(), ZOOM_MAX));
      syncEdit();
    },
    { passive: false },
  );
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
