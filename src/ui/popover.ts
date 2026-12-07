import { DEPOT_RADIUS, HEAL_LIVES, SONIC_COST, SONIC_LEAD, WALL_GAP } from '../config/tuning';
// The upgrade popover above a picked tower or the depot.
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Upgradable } from '../core/types';
import { clamp } from '../core/util';
import { cameraGoal, fitCamera } from '../render/camera';
import { house } from '../render/house';
import { screen } from '../render/canvas';
import { BRANCH_MAX, BRANCH_TEXT, DEPOT_BRANCHES, TOWER_BRANCHES } from '../towers/branches';
import { canSonic, sonicBlast } from '../sim/sonic';
import { refund, removeTower } from '../towers/placement';
import { canHeal, canRepair, healCost, healDepot, needsHeal, repairCost, repairTower, startUpgrade, upgradeCost } from '../towers/upgrades';
import { $ } from './dom';
import { setCount } from './counter';
import { BRANCH_ICONS } from './icons';
import * as motion from './motion';
import { view } from './view';

/**
 * A menu button's parts: icon, price badge, label. The markup is rebuilt only when the icon, label
 * or badge presence changes; a new price just updates the badge in place. Rebuilding mid-entrance
 * would swap in fresh, un-animated parts (a flicker), and the animation's inline styles must not
 * be copied, so we compare against what we wrote, not innerHTML.
 */
function setParts(btn: HTMLElement, icon: string, price: { n: number; prefix?: string; cls: string } | null, name: string): void {
  const shape = icon + (price ? '<em class="price"></em>' : '') + tag(name);
  if (btn.dataset.shape !== shape) {
    btn.dataset.shape = shape;
    btn.innerHTML = shape;
  }
  const em = btn.querySelector('em.price');
  if (!em || !price) return;
  setCount(em as HTMLElement, price.n, price.prefix); // a price that changes rolls to its new value
  const cls = 'price' + (price.cls ? ' ' + price.cls : '');
  if (em.className !== cls) em.className = cls;
}

// The icon from index.html, read once before any animation styles land on it.
const icons = new Map<HTMLElement, string>();
function iconOf(btn: HTMLElement): string {
  if (!icons.has(btn)) icons.set(btn, btn.querySelector('svg')!.outerHTML);
  return icons.get(btn)!;
}

export function openPopover(t: Upgradable): void {
  view.pick = t;
  view.focus = null;
  renderPopover();
  emit('changed');
}

export function closePopover(): void {
  view.pick = null;
  $('pop').hidden = true;
}

export function renderPopover(): void {
  const t = view.pick;
  if (!t) return closePopover();
  const branches = t.kind === 'depot' ? DEPOT_BRANCHES : TOWER_BRANCHES;
  const box = $('brs');
  // the same buttons are updated in place (this runs on every 'changed'), so the open animation isn't cut short
  if (box.dataset.for !== branches.join()) {
    box.innerHTML = '';
    for (const b of branches) {
      const btn = document.createElement('button');
      btn.className = 'pb br';
      btn.style.border = '2.5px solid transparent';
      box.appendChild(btn);
    }
    box.dataset.for = branches.join();
  }
  branches.forEach((b, i) => {
    const btn = box.children[i] as HTMLButtonElement;
    const n = (t.upgrades as Record<string, number>)[b];
    const next = BRANCH_TEXT[b].next;
    const label = Array.isArray(next) ? next[n ? 1 : 0] : next;
    const cost = upgradeCost(t, b);
    // the price badge, the same as on the tray (grey when you can't afford it)
    const price = n >= BRANCH_MAX ? null : { n: cost, cls: S.coins < cost ? 'poor' : '' };
    setParts(btn, BRANCH_ICONS[b][1], price, BRANCH_TEXT[b].name); // the border shows the level
    btn.setAttribute('aria-label', n >= BRANCH_MAX ? `${BRANCH_ICONS[b][0]} at max` : `Upgrade ${BRANCH_ICONS[b][0]}: ${label}, ${cost} coin${cost === 1 ? '' : 's'}`);
    const f = (n / BRANCH_MAX) * 100; // the border fills clockwise with this branch's level
    btn.style.background = `linear-gradient(var(--card),var(--card)) padding-box,conic-gradient(var(--ink) 0 ${f}%,var(--edge) ${f}% 100%) border-box`;
    btn.disabled = n >= BRANCH_MAX || S.coins < cost || !!t.job;
    btn.onclick = () => {
      if (startUpgrade(t, b)) closePopover();
      emit('changed');
    };
  });
  // heal: the house gets lives and wall back, a tower its health. At full health there is no price and
  // nothing to buy (the button stays, greyed, so it's easy to find).
  const heal = $('healBtn');
  heal.hidden = false;
  if (t.kind === 'depot') {
    const full = !needsHeal();
    setParts(heal, iconOf(heal), full ? null : { n: healCost(), cls: S.coins < healCost() ? 'poor' : '' }, 'Heal');
    (heal as HTMLButtonElement).disabled = !canHeal();
    heal.setAttribute('aria-label', full ? 'Heal (nothing to repair)' : `Heal ${HEAL_LIVES} lives for ${healCost()} coins`);
  } else {
    const full = t.hp >= t.maxHp;
    const cost = repairCost(t);
    setParts(heal, iconOf(heal), full ? null : { n: cost, cls: S.coins < cost ? 'poor' : '' }, t.hp <= 0 ? 'Repair' : 'Heal');
    (heal as HTMLButtonElement).disabled = !canRepair(t);
    heal.setAttribute('aria-label', full ? 'Heal (full health)' : `Repair to full health for ${cost} coin${cost === 1 ? '' : 's'}`);
  }
  // the house's sonic bomb: one shockwave that wipes every enemy on the map
  const sonic = $('sonicBtn') as HTMLButtonElement;
  sonic.hidden = t.kind !== 'depot';
  if (t.kind === 'depot') {
    setParts(sonic, iconOf(sonic), { n: SONIC_COST, cls: S.coins < SONIC_COST ? 'poor' : '' }, 'Sonic bomb');
    sonic.disabled = !canSonic();
    sonic.setAttribute('aria-label', `Sonic bomb: wipe every enemy on the map for ${SONIC_COST} coins`);
  }
  const sell = $('pickBtn');
  sell.hidden = t.kind === 'depot';
  if (t.kind !== 'depot') {
    // the coins you get back, bottom left so it doesn't read as a price
    setParts(sell, iconOf(sell), { n: refund(t), prefix: '+', cls: 'back' }, 'Sell');
    sell.setAttribute('aria-label', `Sell tower for ${refund(t)} coins`);
  }
  const pop = $('pop');
  const opening = pop.hidden;
  pop.hidden = false;
  positionPopover(opening); // before it is drawn, so nothing flashes at an old spot
  if (opening) motion.menuIn(menuButtons(), side);
}

/** The label beside a button, on the side away from what was picked: just what it is. */
const tag = (name: string): string => `<span class="tag">${name}</span>`;
const TAG_WIDTH = 130; // room the labels need beside the arc, in px

/** Half a menu button's width, in px (see #pop .pb in style.css). */
const BUTTON = 28;
const GAP = 10; // between buttons, and between the menu and what was picked
const MARGIN = { side: 12, top: 72, bottom: 96 }; // screen edges, the HUD on top, the tray below

const menuButtons = (): HTMLElement[] => [...$('brs').children, $('healBtn'), $('sonicBtn'), $('pickBtn')].filter((b) => !(b as HTMLElement).hidden) as HTMLElement[];

/** How far the house reaches from its centre, in cells: its farthest corner, raised by its ground floor. */
function houseReach(): number {
  const look = house();
  const far = Math.max(...look.ground.outline.map((q) => Math.hypot(q.x, q.y)));
  // the wall rings the house further out (it is drawn while built or being built)
  const walled = S.depot.upgrades.walls > 0 || S.depot.job?.branch === 'walls';
  return Math.max(DEPOT_RADIUS, far + (walled ? WALL_GAP + 0.15 : look.ground.rise));
}

/** Which side the menu is on: 1 right, −1 left. Kept while open, so it doesn't jump as the camera moves. */
let side = 1;

/**
 * The menu: the buttons on an arc beside the tower or house, centred on its right (its left if the
 * right runs off screen). The arc is nudged to stay on screen, clear of the HUD and tray.
 * Runs every frame, so it follows the camera.
 */
export function positionPopover(opening = false): void {
  const t = view.pick;
  if (!t) return;
  // where the item will be once the camera has centred it: the menu waits there, it doesn't chase the camera
  const goal = cameraGoal();
  const p = { x: (t.x - goal.x) * goal.z + screen.width / 2, y: (t.y - goal.y) * goal.z + screen.height / 2 };
  const buttons = menuButtons();
  const clearOf = (t.kind === 'depot' ? houseReach() : 0.4) * goal.z; // the house or tower, in px
  const step = 2 * BUTTON + GAP; // centre to centre along the arc
  // a wide, gentle arc: it spans at most ~70°, and stays well clear of what was picked
  const R = Math.max(clearOf + GAP * 2 + BUTTON * 2, (step * (buttons.length - 1)) / ((70 * Math.PI) / 180));
  const fits = (s: number) => {
    const x = p.x + s * (R + BUTTON + TAG_WIDTH);
    return x >= MARGIN.side && x <= screen.width - MARGIN.side;
  };
  if (opening) side = fits(1) || !fits(-1) ? 1 : -1;
  const da = step / R;
  const a0 = side > 0 ? 0 : Math.PI;
  const at = buttons.map((_, i) => {
    const a = a0 + side * (i - (buttons.length - 1) / 2) * da; // top to bottom on either side
    return { x: Math.cos(a) * R, y: Math.sin(a) * R };
  });
  // nudge the whole arc onto the screen
  const xs = at.map((q) => q.x);
  const ys = at.map((q) => q.y);
  const labelsL = side < 0 ? TAG_WIDTH : 0;
  const labelsR = side > 0 ? TAG_WIDTH : 0;
  const cx = clamp(p.x, MARGIN.side + BUTTON + labelsL - Math.min(...xs), screen.width - MARGIN.side - BUTTON - labelsR - Math.max(...xs));
  const cy = clamp(p.y, MARGIN.top + BUTTON - Math.min(...ys), screen.height - MARGIN.bottom - BUTTON - Math.max(...ys));
  const pop = $('pop');
  pop.style.left = Math.round(cx) + 'px';
  pop.style.top = Math.round(cy) + 'px';
  pop.dataset.side = side > 0 ? 'right' : 'left';
  buttons.forEach((b, i) => {
    // left/top, not translate or transform: GSAP owns the transform for the entrance, and it would
    // absorb a CSS translate into its own (the offset then counts twice until it clears)
    b.style.left = `${Math.round(at[i].x) - BUTTON}px`; // rounded: CSS rejects 1e-15
    b.style.top = `${Math.round(at[i].y) - BUTTON}px`;
  });
}

/** Heals the house; the ring stays open so it can be tapped again. */
export function healPicked(): void {
  const t = view.pick;
  if (t?.kind === 'depot') healDepot();
  else if (t) repairTower(t);
}

/**
 * The house's sonic bomb: the menu closes (an open menu freezes the game), the view zooms out to the whole
 * map, and the wave leaves the house once it is there (the lead is game time, so it scales with fast mode).
 */
export function sonicPicked(): void {
  if (!sonicBlast(SONIC_LEAD * S.speed)) return;
  view.edit = false;
  closePopover();
  fitCamera();
}

/** "sell": the picked tower goes, half its cost comes back. */
export function removePicked(): void {
  const t = view.pick;
  if (!t || t.kind === 'depot') return;
  removeTower(t);
  closePopover();
}
