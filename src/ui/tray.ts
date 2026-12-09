// The tray of towers at the bottom: every type with its price. Drag one onto the map to buy it there.
import { S } from '../core/state';
import type { TowerType } from '../core/types';
import { drawInto } from '../render/canvas';
import { drawTower } from '../render/towers';
import { TOWER_ORDER, TOWERS } from '../towers';
import { gateAvailable } from '../towers/gate';
import { canAfford } from '../towers/placement';
import { startTrayDrag } from '../input/drag';
import { $ } from './dom';
import * as motion from './motion';

let built = false;
/** Whether the gate's slot is showing (it slides in once there is a tunnel to put one on). */
let gateShown = false;

const ICON = 40; // px, the icon canvas inside a 54px button
/** Pixels per cell for each icon: a gate is wider than a tower, so it is drawn smaller. */
const iconScale = (type: TowerType): number => (type === 'gate' ? 24 : 46);

/** The tower as it looks on the map, drawn by the map's own code into a small canvas. */
export function towerIcon(type: TowerType): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 3);
  c.width = c.height = ICON * dpr;
  c.className = 'ti';
  const g = c.getContext('2d')!;
  const z = iconScale(type) * dpr;
  // centred, nudged down a little: the floors rise above the foot
  g.setTransform(z, 0, 0, z, (ICON * dpr) / 2, (ICON * dpr) / 2 + 0.06 * z);
  drawInto(g, () => drawTower({ type, x: 0, y: 0, level: 1, kick: 0, angle: -Math.PI / 2, born: -9 }));
  return c;
}

export function renderTray(): void {
  const tray: HTMLElement = $('tray');
  if (!built) {
    built = true;
    gateShown = false;
    tray.innerHTML = '';
    for (const type of TOWER_ORDER) {
      const def = TOWERS[type];
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.t = type;
      const b = document.createElement('button');
      b.dataset.t = type;
      b.className = 'tb';
      b.append(towerIcon(type));
      b.insertAdjacentHTML('beforeend', `<em>${def.cost}</em>`);
      b.addEventListener('pointerdown', (e) => startTrayDrag(e, type));
      slot.append(b);
      if (type === 'gate') slot.hidden = true; // no tunnel yet
      tray.appendChild(slot);
    }
  }
  // the gate: only once a digger has dug a cell it can stand on; gone again with the last tunnel
  const gateSlot = tray.querySelector<HTMLElement>('.slot[data-t="gate"]');
  const want = gateAvailable();
  if (gateSlot && want !== gateShown) {
    gateShown = want;
    if (want) {
      gateSlot.hidden = false;
      motion.slideIn(gateSlot);
    } else motion.slideOut(gateSlot, () => (gateSlot.hidden = !gateShown));
  }
  // updated in place, so a button mid-drag keeps its pointer
  for (const b of tray.querySelectorAll<HTMLElement>('.tb')) {
    const type = b.dataset.t as TowerType;
    const def = TOWERS[type];
    const ok = S.phase === 'play' && canAfford(type);
    b.classList.toggle('poor', !ok);
    b.setAttribute('aria-label', `${def.name}, ${def.cost} coins${ok ? '' : ' (not enough coins)'}`);
  }
}

/** New game: rebuild from scratch. */
export function resetTray(): void {
  built = false;
}
