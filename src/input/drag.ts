// Dragging towers: new ones from the tray, placed ones around the map.
import { DRAG_LIFT } from '../config/tuning';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Tower, TowerType } from '../core/types';
import { key } from '../core/util';
import { toWorld } from '../render/camera';
import { cellOpen, tunnelSpot } from '../enemies/digger/tunnels';
import { gateSpot } from '../towers/gate';
import { TOWERS } from '../towers';
import * as act from '../sim/log';
import { canAfford } from '../towers/placement';
import * as motion from '../ui/motion';
import { closePopover } from '../ui/popover';
import { view } from '../ui/view';

/** The ghost floats above the finger and snaps to the nearest build spot. */
function follow(sx: number, sy: number): void {
  const d = view.drag!;
  const w = toWorld(sx, sy - DRAG_LIFT);
  d.world = w;
  d.cell = null;
  if (d.type === 'gate') return snapToTunnel(w);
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

/** Gates go only on dug tunnel cells: the ghost snaps to the nearest free one, from a good way off. */
function snapToTunnel(w: { x: number; y: number }): void {
  const d = view.drag!;
  let best = 1.6;
  for (const t of S.tunnels)
    t.cells.forEach((c, i) => {
      if (!cellOpen(t, i)) return;
      const own = d.from && d.from.x === c.x && d.from.y === c.y; // a moved gate may go back where it was
      if (!own && !gateSpot(c.x, c.y, d.from)) return;
      const p = tunnelSpot(t, i);
      const dist = Math.hypot(p.x - w.x, p.y - w.y);
      if (dist < best) {
        best = dist;
        d.cell = { x: c.x, y: c.y };
      }
    });
}

export function startTrayDrag(e: PointerEvent, type: TowerType, button: HTMLElement): void {
  if (S.phase !== 'play') return;
  e.preventDefault();
  closePopover();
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
    if (!d.from && !canAfford(d.type)) {
      view.drag = null;
      return notEnough(d);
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
    if (!cancel && d.cell && (d.cell.x !== d.from.x || d.cell.y !== d.from.y) && act.move(d.from, d.cell.x, d.cell.y))
      view.focus = { tower: d.from, until: S.clock + 1.4 };
    emit('changed');
    return;
  }
  if (!d.moving) {
    // a tap on a tray button: a nudge to drag it (or to save up for it)
    if (!canAfford(d.type)) return notEnough(d);
    if (d.button) motion.wiggle(d.button);
    flashHint('drag it onto the map');
    return;
  }
  if (!cancel && d.cell) {
    const t = act.place(d.cell.x, d.cell.y, d.type);
    if (t) view.focus = { tower: t, until: S.clock + 1.4 };
  } else if (!cancel && d.type === 'gate') flashHint(S.tunnels.some((t) => t.dug > 0) ? 'drop it on a tunnel' : 'no tunnel to block yet');
  emit('changed');
}

let hintTimer: ReturnType<typeof setTimeout> | undefined;
/** A hint over the tray for a moment ("drag it onto the map"), then back to the usual one. */
function flashHint(text: string): void {
  view.flash = text;
  emit('changed');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => {
    view.flash = null;
    emit('changed');
  }, 1500);
}

function notEnough(d: { type: TowerType; button?: HTMLElement }): void {
  if (d.button) motion.wiggle(d.button);
  const need = TOWERS[d.type].cost - S.coins;
  flashHint(`${need} more coin${need === 1 ? '' : 's'} for this one`);
}

/** Drags follow the pointer anywhere on the page (they start on the tray, outside the canvas). */
export function bindDrag(): void {
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', (e) => onEnd(e, false));
  addEventListener('pointercancel', (e) => onEnd(e, true));
}
