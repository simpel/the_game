import { DEPOT_RADIUS, HEALTH_UP, ROAD_WIDTH, SONIC_COST, SONIC_LEAD, WALL_GAP } from '../config/tuning';
// The upgrade popover above a picked tower or the depot.
import { emit } from '../core/events';
import { roadLength, S } from '../core/state';
import { roadPos } from '../world/road';
import type { TowerBranch, Upgradable } from '../core/types';
import { TOWERS } from '../towers';
import { clamp } from '../core/util';
import { cam, cameraGoal, cameraMoving, fitCamera } from '../render/camera';
import { house } from '../render/house';
import { screen } from '../render/canvas';
import { BRANCH_TEXT, DEPOT_BRANCHES, GATE_BRANCHES, TOWER_BRANCHES } from '../towers/branches';
import * as act from '../sim/log';
import { canSonic } from '../sim/sonic';
import { refund } from '../towers/placement';
import { canHeal, canRepair, gateTorn, healCost, repairCost, upgradeCost, wallTorn } from '../towers/upgrades';
import { $ } from './dom';
import { setCount } from './counter';
import { BRANCH_ICONS } from './icons';
import * as motion from './motion';
import gsap from 'gsap';
import { view } from './view';
import { standAt } from '../towers/gate';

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
  const branches = t.kind === 'depot' ? DEPOT_BRANCHES : t.type === 'gate' ? GATE_BRANCHES : TOWER_BRANCHES;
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
    const next = (t.kind === 'tower' && TOWERS[t.type].upgradeText?.[b as TowerBranch]) || BRANCH_TEXT[b].next;
    // a torn-down wall is bought again at its level: the button says Rebuild
    const rebuild = t.kind === 'depot' && b === 'walls' && wallTorn();
    const label = rebuild ? 'rebuild the wall' : Array.isArray(next) ? next[n ? 1 : 0] : next;
    const cost = upgradeCost(t, b);
    // the price badge, the same as on the tray (grey when you can't afford it)
    const price = { n: cost, cls: S.coins < cost ? 'poor' : '' };
    setParts(btn, BRANCH_ICONS[b][1], price, rebuild ? 'Rebuild' : BRANCH_TEXT[b].name); // the border shows the level
    btn.setAttribute('aria-label', `${rebuild ? 'Walls' : 'Upgrade ' + BRANCH_ICONS[b][0]}: ${label}, ${cost} coin${cost === 1 ? '' : 's'}`);
    const f = (1 - 0.7 ** n) * 100; // the border fills clockwise with this branch's level, never quite full (no ceiling)
    btn.style.background = `linear-gradient(var(--card),var(--card)) padding-box,conic-gradient(var(--ink) 0 ${f}%,var(--edge) ${f}% 100%) border-box`;
    btn.disabled = S.coins < cost || !!t.job;
    btn.onclick = () => {
      if (act.upgrade(t, b)) closePopover();
      emit('changed');
    };
  });
  // the house buys +HEALTH_UP health (no ceiling); a tower is healed back to full. A tower at full health
  // shows no price and nothing to buy (the button stays, greyed, so it's easy to find).
  const heal = $('healBtn');
  heal.hidden = false;
  if (t.kind === 'depot') {
    setParts(heal, iconOf(heal), { n: healCost(), cls: S.coins < healCost() ? 'poor' : '' }, `+${HEALTH_UP} health`);
    (heal as HTMLButtonElement).disabled = !canHeal();
    heal.setAttribute('aria-label', `${HEALTH_UP} more health for ${healCost()} coins`);
  } else {
    const full = t.hp >= t.maxHp;
    const cost = repairCost(t);
    const rebuilding = !!t.job?.rebuild;
    // a torn-down gate is built up again (like the house wall): the button says Rebuild
    const label = rebuilding || gateTorn(t) ? 'Rebuild' : t.hp <= 0 ? 'Repair' : 'Heal';
    setParts(heal, iconOf(heal), full || rebuilding ? null : { n: cost, cls: S.coins < cost ? 'poor' : '' }, label);
    (heal as HTMLButtonElement).disabled = !canRepair(t);
    heal.setAttribute('aria-label', rebuilding ? 'Rebuilding' : full ? 'Heal (full health)' : `${label} to full health for ${cost} coin${cost === 1 ? '' : 's'}`);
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
    setParts(sell, iconOf(sell), { n: refund(t), prefix: '+', cls: 'refund' }, 'Sell');
    sell.setAttribute('aria-label', `Sell tower for ${refund(t)} coins`);
  }
  const pop = $('pop');
  const opening = pop.hidden;
  pop.hidden = false;
  positionPopover(opening); // before it is drawn, so nothing flashes at an old spot
  if (opening) {
    // the camera zooms and glides into place first; the menu comes out once it is there (positionPopover)
    gsap.set(menuButtons(), { autoAlpha: 0 });
    menuWaiting = true;
  }
}

/** The label beside a button, on the side away from what was picked: just what it is. */
const tag = (name: string): string => `<span class="tag">${name}</span>`;

/** Half a menu button's width, in px (see #pop .pb in style.css). */
const BUTTON = 28;
const GAP = 10; // between the menu and what was picked
const SPACING = 22; // between neighbouring buttons on the arc
export const MENU_MARGIN = { side: 12, top: 72, bottom: 96 };
const MARGIN = MENU_MARGIN; // screen edges, the HUD on top, the tray below

const menuButtons = (): HTMLElement[] => [...$('brs').children, $('healBtn'), $('sonicBtn'), $('pickBtn')].filter((b) => !(b as HTMLElement).hidden) as HTMLElement[];

/** How far the house reaches from its centre, in cells: its farthest corner, raised by its ground floor. */
function houseReach(): number {
  const look = house();
  const far = Math.max(...look.ground.outline.map((q) => Math.hypot(q.x, q.y)));
  // the wall rings the house further out (it is drawn while built or being built)
  const walled = S.depot.upgrades.walls > 0 || S.depot.job?.branch === 'walls';
  return Math.max(DEPOT_RADIUS, far + (walled ? WALL_GAP + 0.15 : look.ground.rise));
}

/** Where the arc's middle points from the picked item (radians, 0 = right). Chosen on open, kept while open. */
let heading = 0;
/** The menu is laid out but waits, hidden, for the camera to arrive before it comes out. */
let menuWaiting = false;
/** Zoom the arc was laid out at, and how far the arc's centre sits from the item (px at that zoom). Later zooms scale the whole menu, so it lies on the ground. */
let layoutZ = 1;
let nudge = { x: 0, y: 0 };
/** The last arc laid out, relative to the picked item in px: button centres, label widths and sides, the item's reach. */
let layout: { at: { x: number; y: number }[]; tags: number[]; clearOf: number } | null = null;

/** A label's box beside button q (px, relative to the item): on the outside, the side the button lies to. */
function tagBox(q: { x: number; y: number }, w: number) {
  const x0 = q.x >= 0 ? q.x + BUTTON + 12 : q.x - BUTTON - 12 - w;
  return { x0, x1: x0 + w, y0: q.y - 10, y1: q.y + 10 };
}

/**
 * The box the open menu and its item cover, in px relative to the item's centre: the item, every
 * button and every label. The camera centres it, so item and menu sit in the middle of the screen together.
 */
export function menuSpan(): { x0: number; x1: number; y0: number; y1: number } | null {
  if (!view.pick || !layout) return null;
  const { at, tags, clearOf } = layout;
  const box = { x0: -clearOf, x1: clearOf, y0: -clearOf, y1: clearOf };
  at.forEach((q, i) => {
    const t = tags[i] ? tagBox(q, tags[i]) : null;
    box.x0 = Math.min(box.x0, q.x - BUTTON, t?.x0 ?? Infinity);
    box.x1 = Math.max(box.x1, q.x + BUTTON, t?.x1 ?? -Infinity);
    box.y0 = Math.min(box.y0, q.y - BUTTON);
    box.y1 = Math.max(box.y1, q.y + BUTTON);
  });
  return box;
}

/** Button centres on an arc of radius R whose middle points along `h`, ordered top to bottom. */
function arc(n: number, R: number, da: number, h: number) {
  const dir = Math.cos(h) >= 0 ? 1 : -1; // top to bottom on either side
  return Array.from({ length: n }, (_, i) => {
    const a = h + dir * (i - (n - 1) / 2) * da;
    return { x: Math.cos(a) * R, y: Math.sin(a) * R };
  });
}

/** Road centreline points every half cell, for keeping the menu off the road. */
function roadSamples(): { x: number; y: number }[] {
  const out = [];
  for (let d = 0; d <= roadLength(); d += 0.5) out.push(roadPos(d));
  return out;
}

/**
 * How bad an arc at heading h would be: buttons and labels over the road or other towers, or off
 * screen, cost most; then a slight wish for the right, then the left (labels read best beside the item).
 */
function arcCost(t: Upgradable, p: { x: number; y: number }, z: number, at: { x: number; y: number }[], tags: number[], road: { x: number; y: number }[], h: number): number {
  const pts: { x: number; y: number }[] = [];
  at.forEach((q, i) => {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) pts.push({ x: q.x + dx * BUTTON, y: q.y + dy * BUTTON });
    if (tags[i]) {
      const b = tagBox(q, tags[i]);
      for (let x = b.x0; x <= b.x1; x += 16) pts.push({ x, y: q.y });
    }
  });
  const roadR = ROAD_WIDTH / 2 + 0.1;
  const base = standAt(t);
  let cost = 0;
  // a label running into another button or label is the worst: an arc heading up or down puts labels
  // across their neighbours, so those headings lose unless nothing else fits
  const boxes = at.map((q) => ({ x0: q.x - BUTTON, x1: q.x + BUTTON, y0: q.y - BUTTON, y1: q.y + BUTTON }));
  const labels = at.map((q, i) => (tags[i] ? tagBox(q, tags[i]) : null));
  const hit = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => a.x0 < b.x1 + 4 && b.x0 < a.x1 + 4 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2;
  labels.forEach((l, i) => {
    if (!l) return;
    boxes.forEach((b, j) => j !== i && hit(l, b) && (cost += 20));
    labels.forEach((m, j) => j > i && m && hit(l, m) && (cost += 20));
  });
  for (const q of pts) {
    const sx = p.x + q.x;
    const sy = p.y + q.y;
    if (sx < MARGIN.side || sx > screen.width - MARGIN.side || sy < MARGIN.top || sy > screen.height - MARGIN.bottom) cost += 3;
    const w = { x: base.x + q.x / z, y: base.y + q.y / z };
    if (road.some((r) => Math.abs(r.x - w.x) < roadR + 0.25 && Math.abs(r.y - w.y) < roadR + 0.25 && Math.hypot(r.x - w.x, r.y - w.y) < roadR + 0.25)) cost += 1;
    if (S.towers.some((o) => o !== t && Math.hypot(o.x - w.x, o.y - w.y) < 0.5)) cost += 1;
  }
  return cost + 0.4 * (1 - Math.cos(h)) + 0.3 * Math.abs(Math.sin(h));
}

/**
 * The menu: the buttons on an arc round the tower or house, at whatever angle keeps them and their
 * labels off the road and other towers (right if nothing is in the way), labels on the outside.
 * The arc is nudged to stay on screen, clear of the HUD and tray. Runs every frame, so it follows the camera.
 */
export function positionPopover(opening = false): void {
  const t = view.pick;
  if (!t) return;
  // where the item will be once the camera has centred it: the menu waits there, it doesn't chase the camera
  // once it is out, it is fixed to the ground: the current camera places it and its zoom scales it
  const goal = opening || menuWaiting ? cameraGoal() : cam;
  if (opening) layoutZ = goal.z;
  const k = goal.z / layoutZ;
  const stand = standAt(t); // a gate stands on its tunnel's curve, off its cell
  const p = { x: (stand.x - goal.x) * goal.z + screen.width / 2, y: (stand.y - goal.y) * goal.z + screen.height / 2 };
  const buttons = menuButtons();
  const tags = buttons.map((b) => (b.querySelector('.tag') as HTMLElement | null)?.offsetWidth ?? 0);
  const clearOf = (t.kind === 'depot' ? houseReach() : 0.4) * layoutZ; // the house or tower, in px
  const step = 2 * BUTTON + SPACING; // centre to centre along the arc
  // a wide, gentle arc: it spans at most ~95° (wider apart buttons, the arc still close), and stays well clear of what was picked
  const R = Math.max(clearOf + GAP * 2 + BUTTON * 2, (step * (buttons.length - 1)) / ((95 * Math.PI) / 180));
  const da = step / R;
  if (opening) {
    const road = roadSamples();
    let best = Infinity;
    for (let k = 0; k < 24; k++) {
      const h = (k / 24) * 2 * Math.PI;
      const c = arcCost(t, p, layoutZ, arc(buttons.length, R, da, h), tags, road, h);
      if (c < best) (best = c), (heading = h);
    }
  }
  const at = arc(buttons.length, R, da, heading);
  layout = { at, tags, clearOf };
  if (opening) {
    // nudge the whole arc, labels included, onto the screen (only on open; after that it follows the ground)
    const box = menuSpan()!;
    nudge = {
      x: clamp(p.x, MARGIN.side - box.x0, screen.width - MARGIN.side - box.x1) - p.x,
      y: clamp(p.y, MARGIN.top - box.y0, screen.height - MARGIN.bottom - box.y1) - p.y,
    };
  }
  const cx = p.x + nudge.x * k;
  const cy = p.y + nudge.y * k;
  const pop = $('pop');
  pop.style.left = Math.round(cx) + 'px';
  pop.style.top = Math.round(cy) + 'px';
  pop.style.transform = `scale(${k})`;
  buttons.forEach((b, i) => {
    // left/top, not translate or transform: GSAP owns the transform for the entrance, and it would
    // absorb a CSS translate into its own (the offset then counts twice until it clears)
    b.style.left = `${Math.round(at[i].x) - BUTTON}px`; // rounded: CSS rejects 1e-15
    b.style.top = `${Math.round(at[i].y) - BUTTON}px`;
    b.classList.toggle('tl', at[i].x < 0); // the label on the outside: left of a button left of the item
  });
  // the camera has landed: the discs fly out from the item's centre (it can sit off the arc's centre
  // when the arc was nudged onto the screen), one after another
  if (menuWaiting && !opening && !cameraMoving()) {
    menuWaiting = false;
    motion.menuIn(buttons, at.map((q) => ({ x: -nudge.x - q.x, y: -nudge.y - q.y })));
  }
}

/** Heals the house; the ring stays open so it can be tapped again. */
export function healPicked(): void {
  const t = view.pick;
  if (t) act.repair(t);
}

/**
 * The house's sonic bomb: the menu closes (an open menu freezes the game), the view zooms out to the whole
 * map, and the wave leaves the house once it is there (the lead is game time, so it scales with fast mode).
 */
export function sonicPicked(): void {
  if (!act.sonic(SONIC_LEAD * S.speed)) return;
  view.edit = false;
  closePopover();
  fitCamera();
}

/** "sell": the picked tower goes, half its cost comes back. */
export function removePicked(): void {
  const t = view.pick;
  if (!t || t.kind === 'depot') return;
  act.sell(t);
  closePopover();
  // back out to the whole map (as overview() in input/modes, which imports this file)
  view.edit = false;
  fitCamera();
  emit('changed');
}
