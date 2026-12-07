// The menu behind the coin button: the pending upgrade pick (if any) and the tower shop. Pauses the game.
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Offer, Perk } from '../core/types';
import { fitCamera } from '../render/camera';
import { takePerk } from '../sim/progression';
import { TOWER_ORDER, TOWERS } from '../towers';
import { buyTower } from '../towers/placement';
import { $ } from './dom';
import { TEMPO_ICON, towerSwatch } from './icons';
import * as motion from './motion';
import { Overlay } from './overlay';
import { closePopover } from './popover';
import { view } from './view';

let shownOffer: Offer | null = null;

function perkIcon(p: Perk): string {
  if (p.icon === 'tempo') return TEMPO_ICON;
  if (p.icon === 'coins') return `<span class="price">${p.coins}</span>`;
  return `<i class="sh ring"></i>`;
}

function renderOffer(): void {
  shownOffer = S.offer;
  $('pickSec').hidden = !S.offer;
  const box = $('cards');
  box.innerHTML = '';
  if (!S.offer) return;
  const gain = S.offer.roadGain;
  for (const p of S.offer.perks) {
    const b = document.createElement('button');
    b.className = 'card';
    b.innerHTML = `<span class="ic">${perkIcon(p)}</span><span><b>${p.label}</b><small>${p.sub}</small></span><span class="g">+${gain} road</span>`;
    b.onclick = () => choosePerk(p);
    box.appendChild(b);
  }
}

function renderShop(): void {
  const box = $('shopCards');
  box.innerHTML = '';
  for (const type of TOWER_ORDER) {
    const def = TOWERS[type];
    const b = document.createElement('button');
    b.className = 'card';
    b.disabled = S.coins < def.cost;
    b.setAttribute('aria-label', `Buy ${def.name} for ${def.cost} coins`);
    b.innerHTML = `<span class="ic">${towerSwatch(def.shape, def.color)}</span><span><b>${def.name}</b><small>${def.desc}</small></span><span class="own">${S.inventory[type]} in tray</span><span class="price">${def.cost}</span>`;
    b.onclick = () => {
      buyTower(type);
      renderShop();
    };
    box.appendChild(b);
  }
}

function choosePerk(p: Perk): void {
  takePerk(p);
  if (view.edit) {
    view.edit = false;
    closePopover();
  }
  fitCamera(); // the map grew: zoom out to show all of it
  if (S.offer) {
    // the next one was waiting: keep the menu open on it
    renderOffer();
    renderShop();
    motion.cardsIn($('cards').children);
  } else Overlay.close('offer');
  emit('changed');
}

export function openShop(): void {
  if (S.phase !== 'play') return;
  closePopover();
  renderOffer();
  renderShop();
  Overlay.open('offer'); // staggers the cards in
}

/** Called on every 'changed': picks up a new offer while the menu is open. */
export function refreshShop(): void {
  if (S.offer !== shownOffer) {
    renderOffer();
    if (Overlay.isOpen('offer')) motion.cardsIn($('cards').children);
  }
}

/** Keyboard 1–3 picks a card. */
export function pickCard(i: number): void {
  if (!Overlay.isOpen('offer') || !S.offer) return;
  ($('cards').children[i] as HTMLElement | undefined)?.click();
}

export function closeShop(): void {
  Overlay.close('offer');
}

$('coinBtn').onclick = openShop;
$('offerLater').onclick = closeShop;
