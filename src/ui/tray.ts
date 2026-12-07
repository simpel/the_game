// The tray of towers at the bottom: every type with its price. Drag one onto the map to buy it there.
import { S } from '../core/state';
import { TOWER_ORDER, TOWERS } from '../towers';
import { canAfford } from '../towers/placement';
import { startTrayDrag } from '../input/drag';
import { $ } from './dom';
import { towerSwatch } from './icons';

let built = false;

export function renderTray(): void {
  const tray: HTMLElement = $('tray');
  if (!built) {
    built = true;
    tray.innerHTML = '';
    for (const type of TOWER_ORDER) {
      const def = TOWERS[type];
      const slot = document.createElement('div');
      slot.className = 'slot';
      const b = document.createElement('button');
      b.dataset.t = type;
      b.className = 'tb';
      b.innerHTML = towerSwatch(def.shape, def.color) + `<em>${def.cost}</em>`;
      b.addEventListener('pointerdown', (e) => startTrayDrag(e, type));
      slot.append(b);
      tray.appendChild(slot);
    }
  }
  // updated in place, so a button mid-drag keeps its pointer
  for (const b of tray.querySelectorAll<HTMLElement>('.tb')) {
    const type = b.dataset.t as keyof typeof TOWERS;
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
