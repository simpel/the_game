// The tray of towers at the bottom: drag one onto the map.
import { S } from '../core/state';
import { TOWER_ORDER, TOWERS } from '../towers';
import { startTrayDrag } from '../input/drag';
import { $ } from './dom';
import { towerSwatch } from './icons';
import { view } from './view';

let signature = '';

export function renderTray(): void {
  const tray: HTMLElement = $('tray');
  if (view.drag) {
    // mid-drag: update counts in place so the dragged button keeps its pointer
    for (const b of tray.querySelectorAll<HTMLElement>('.tb')) {
      const n = S.inventory[b.dataset.t as keyof typeof S.inventory];
      b.classList.toggle('empty', !n);
      const em = b.querySelector('em');
      if (em) em.textContent = String(n);
    }
    return;
  }
  const sig = TOWER_ORDER.map((t) => S.inventory[t] + ':' + (S.coins >= TOWERS[t].cost)).join();
  if (sig === signature) return;
  signature = sig;
  tray.innerHTML = '';
  for (const type of TOWER_ORDER) {
    const def = TOWERS[type];
    const n = S.inventory[type];
    const slot = document.createElement('div');
    slot.className = 'slot';
    const b = document.createElement('button');
    b.dataset.t = type;
    b.className = 'tb' + (n ? '' : ' empty');
    b.setAttribute('aria-label', def.name);
    b.innerHTML = towerSwatch(def.shape, def.color) + (n ? `<em>${n}</em>` : '');
    b.addEventListener('pointerdown', (e) => startTrayDrag(e, type));
    slot.append(b);
    tray.appendChild(slot);
  }
}

/** New game: rebuild from scratch. */
export function resetTray(): void {
  signature = '';
}
