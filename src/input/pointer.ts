// Canvas gestures: pan, pinch and wheel zoom, taps, and press-and-drag on a placed tower.
import { DEPOT_RADIUS, TAP_PX, ZOOM_MAX } from '../config/tuning';
import { S } from '../core/state';
import type { Point, Tower, Upgradable } from '../core/types';
import { clamp, key } from '../core/util';
import { cam, minZoom, stopCamera, toWorld, zoomAt } from '../render/camera';
import { canvas } from '../render/canvas';
import { closePopover } from '../ui/popover';
import { view } from '../ui/view';
import { cancelTowerDrag, startTowerDrag } from './drag';
import { enterEdit, focusItem, overview, syncEdit } from './modes';
import { standAt } from '../towers/gate';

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
    const p = standAt(t); // a gate stands on its tunnel's curve
    const d = Math.hypot(p.x - w.x, p.y - w.y);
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


/** The house or tower under a tap, if any. */
function itemAt(sx: number, sy: number): Upgradable | null {
  const w = toWorld(sx, sy);
  const reach = TAP_PX / cam.z;
  if (Math.hypot(w.x, w.y) <= Math.max(DEPOT_RADIUS, reach) && !S.towerAt.has(key(Math.round(w.x), Math.round(w.y)))) return S.depot;
  return towerNear(sx, sy);
}

function tap(sx: number, sy: number): void {
  if (S.phase !== 'play') return;
  const w = toWorld(sx, sy);
  const item = itemAt(sx, sy);
  if (view.pick) {
    // a menu is open: another tower or the house switches to it (same zoom, the camera just moves),
    // a tap on nothing deselects and zooms back out
    const was = view.pick;
    closePopover();
    if (!item) return overview();
    if (item !== was) focusItem(item);
    return;
  }
  // overview: a tap on the house or a tower zooms in on it with its menu already open;
  // a tap near the road or a build spot just zooms in there
  if (!view.edit) {
    if (item) focusItem(item);
    else if (editableNear(w, Math.max(1, TAP_PX / cam.z))) enterEdit(w);
    return;
  }
  if (!item) return overview(); // edit: a tap on nothing zooms back out
  focusItem(item); // same zoom, item and menu centred
}

/** Canvas gestures: pan, pinch and wheel zoom, taps, and press-and-drag on a placed tower. */
export function bindPointer(): void {
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stopCamera();
    if (pointers.size === 1) {
      const t = S.phase === 'play' && view.edit ? towerNear(e.clientX, e.clientY) : null;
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
      const was = view.pick;
      closePopover(); // closed first, so the next one opens fresh (its own arc and entrance)
      if (was !== g.tower) focusItem(g.tower);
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
