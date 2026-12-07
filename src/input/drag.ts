// Dragging towers: new ones from the tray, placed ones around the map.
import { DRAG_LIFT } from '../config/tuning';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Tower, TowerType } from '../core/types';
import { key } from '../core/util';
import { toWorld } from '../render/camera';
import { moveTower, placeTower } from '../towers/placement';
import { $ } from '../ui/dom';
import * as motion from '../ui/motion';
import { closePopover } from '../ui/popover';
import { openShop } from '../ui/shop';
import { view } from '../ui/view';
import { setMode } from './modes';

/** The ghost floats above the finger and snaps to the nearest build spot. */
function follow(sx: number, sy: number): void {
  const d = view.drag!;
  const w = toWorld(sx, sy - DRAG_LIFT);
  d.world = w;
  d.cell = null;
  let best = 0.9;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const x = Math.round(w.x) + dx;
      const y = Math.round(w.y) + dy;
      const dist = Math.hypot(x - w.x, y - w.y);
      if (dist < best && S.buildSpots.has(key(x, y))) {
        best = dist;
        d.cell = { x, y };
      }
    }
}

export function startTrayDrag(e: PointerEvent, type: TowerType): void {
  if (S.phase !== 'play') return;
  e.preventDefault();
  closePopover();
  if (view.mode === 'delete') setMode('build');
  const button = e.currentTarget as HTMLElement;
  try {
    button.releasePointerCapture(e.pointerId);
  } catch {
    /* not captured */
  }
  view.drag = { pointerId: e.pointerId, type, startX: e.clientX, startY: e.clientY, moving: false, cell: null, world: { x: 0, y: 0 }, button };
}

export function startTowerDrag(e: PointerEvent, t: Tower): void {
  view.drag = { pointerId: e.pointerId, type: t.type, from: t, startX: e.clientX, startY: e.clientY, moving: true, cell: null, world: { x: t.x, y: t.y } };
  S.buildSpots.add(key(t.x, t.y)); // it may go back where it was
  follow(e.clientX, e.clientY);
}

export function cancelTowerDrag(): void {
  const d = view.drag;
  if (!d?.from) return;
  S.buildSpots.delete(key(d.from.x, d.from.y));
  view.drag = null;
}

function onMove(e: PointerEvent): void {
  const d = view.drag;
  if (!d || e.pointerId !== d.pointerId) return;
  if (!d.moving && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 8) {
    if (!S.inventory[d.type]) {
      view.drag = null;
      return;
    }
    d.moving = true;
  }
  if (d.moving) follow(e.clientX, e.clientY);
}

function onEnd(e: PointerEvent, cancel: boolean): void {
  const d = view.drag;
  if (!d || e.pointerId !== d.pointerId) return;
  view.drag = null;
  if (d.from) {
    S.buildSpots.delete(key(d.from.x, d.from.y));
    if (!cancel && d.cell && (d.cell.x !== d.from.x || d.cell.y !== d.from.y) && moveTower(d.from, d.cell.x, d.cell.y))
      view.focus = { tower: d.from, until: S.clock + 1.4 };
    emit('changed');
    return;
  }
  if (!d.moving) {
    // a tap on a tray button: empty slot opens the shop, otherwise a nudge to drag it
    if (!S.inventory[d.type]) return openShop();
    if (d.button) motion.wiggle(d.button);
    const hint = $('hint');
    hint.textContent = 'drag it onto the map';
    hint.style.opacity = 1;
    clearTimeout(hint._t);
    hint._t = setTimeout(() => emit('changed'), 1500);
    return;
  }
  if (!cancel && d.cell) {
    const t = placeTower(d.cell.x, d.cell.y, d.type);
    if (t) view.focus = { tower: t, until: S.clock + 1.4 };
  }
  emit('changed');
}

/** Drags follow the pointer anywhere on the page (they start on the tray, outside the canvas). */
export function bindDrag(): void {
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', (e) => onEnd(e, false));
  addEventListener('pointercancel', (e) => onEnd(e, true));
}
