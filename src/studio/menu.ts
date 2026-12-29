// A tower's menu on a picture: the game's ring of upgrades (game/Popover.tsx, #pop in style.css) drawn into a canvas,
// so the preview and the saved picture are the same at any size. Measures are the game's own pixels, times `u`.
import { Heart, X, type LucideIcon } from 'lucide-react';
import { PerspectiveCamera, Vector3 } from 'three';
import { PALETTE } from '../config/palette';
import { towerNum } from '../core/numbers';
import type { Tower } from '../core/types';
import type { aimShot, Shot } from '../render/scene';
import { BRANCH_TEXT, TOWER_BRANCHES } from '../towers/branches';
import { upgradeCost } from '../towers/upgrades';
import { BRANCH_ICONS } from '../ui/icons';
import { viewOf, type Doc, type Level, type TowerItem } from './doc';
import { formatOf } from './formats';
import { CARD, disc, drawIcon, GOLD, label, MUTED, shadow } from './paint';
import { FONT } from './title';

const BUTTON = 28; // half a button
const RING = 2 * BUTTON + 20;
const STEP = 2 * BUTTON + 22;
const [EDGE, GREEN] = ['#d9d0c1', '#5a9e6a'];

interface Button {
  icon: LucideIcon;
  filled: boolean;
  name: string;
  price: string;
  /** 0..1 of the border; none: no border. */
  level?: number;
  off?: boolean;
  sell?: boolean;
}
function buttonsOf(t: TowerItem): Button[] {
  const cost = (b: Level, level: number): number => upgradeCost({ kind: 'tower', type: t.type, upgrades: { ...t.up, [b]: level } } as unknown as Tower, b);
  const branches = TOWER_BRANCHES as Level[];
  let spent = towerNum(t.type, 'cost');
  for (const b of branches) for (let l = 0; l < t.up[b]; l++) spent += cost(b, l);
  return [
    ...branches.map((b) => ({ icon: BRANCH_ICONS[b][1], filled: BRANCH_ICONS[b][2], name: BRANCH_TEXT[b].name, price: `${cost(b, t.up[b])}`, level: 1 - 0.7 ** t.up[b] })),
    { icon: Heart, filled: true, name: 'Heal', price: '', off: true }, // at full health there is nothing to buy
    { icon: X, filled: false, name: 'Sell', price: `+${Math.floor(spent / 2)}`, sell: true },
  ];
}

/** A button's size, in percent of the picture's shorter side: as the device shows it, if nothing else is picked. */
export function menuSize(d: Doc, t: TowerItem): number {
  const f = formatOf(d.format);
  return t.menu?.size ?? (f.screen ? Math.round((2 * BUTTON * f.screen.scale * 1000) / Math.min(f.w, f.h)) / 10 : 11);
}

const eye = new PerspectiveCamera();
const HEADINGS = { right: 0, below: Math.PI / 2, left: Math.PI, above: -Math.PI / 2 };

/** Draws the open menu, if a tower has one, into a picture `w` by `h`. */
export function drawMenu(pen: CanvasRenderingContext2D, aim: typeof aimShot, d: Doc, w: number, h: number): void {
  const t = d.towers.find((o) => o.menu);
  if (!t?.menu) return;
  const shot: Shot = { ...viewOf(d), width: w, height: h, reach: 0, house: false }; // only the camera counts here
  aim(eye, shot);
  const on = (dx: number, dy: number, up: number) => {
    const q = new Vector3(t.x + dx, up, t.y + dy).project(eye);
    return { x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h };
  };
  const at = on(0, 0, 0.2);
  const turn = (shot.turn * Math.PI) / 180;
  const side = on(0.5 * Math.cos(turn), -0.5 * Math.sin(turn), 0.2); // half a cell across the picture
  const u = ((menuSize(d, t) / 100) * Math.min(w, h)) / (2 * BUTTON);
  const R = Math.hypot(side.x - at.x, side.y - at.y) + RING * u;
  const heading = t.menu.side === 'auto' ? (at.x < w / 2 ? 0 : Math.PI) : HEADINGS[t.menu.side];
  const all = buttonsOf(t);
  const dir = Math.cos(heading) > -0.01 ? 1 : -1; // top to bottom on either side
  all.forEach((b, i) => {
    const a = heading + dir * (i - (all.length - 1) / 2) * ((STEP * u) / R);
    pen.save();
    pen.translate(at.x + Math.cos(a) * R, at.y + Math.sin(a) * R);
    pen.scale(u, u);
    button(pen, b, u, Math.cos(a), Math.sin(a));
    pen.restore();
  });
}

/** One button round (0, 0), its label on the outside of the ring, toward (ox, oy). */
function button(pen: CanvasRenderingContext2D, b: Button, u: number, ox: number, oy: number): void {
  pen.save();
  shadow(pen, u, 4, 14, 0.16);
  disc(pen, BUTTON, b.level === undefined ? CARD : EDGE);
  pen.restore();
  if (b.level !== undefined) {
    if (b.level > 0) {
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.arc(0, 0, BUTTON, -Math.PI / 2, -Math.PI / 2 + b.level * 2 * Math.PI);
      pen.fillStyle = PALETTE.ink;
      pen.fill();
    }
    disc(pen, BUTTON - 2.5, CARD);
  }

  pen.save();
  pen.globalAlpha = b.off ? 0.45 : 1;
  drawIcon(pen, b.icon, b.sell ? 16 : 18, b.off ? MUTED : PALETTE.ink, b.filled);
  pen.restore();

  pen.textBaseline = 'middle';
  pen.font = `600 11px ${FONT}`;
  if (b.price) {
    const wide = Math.max(22, pen.measureText(b.price).width + 12);
    const x = b.sell ? -BUTTON - 2 : BUTTON + 2 - wide;
    const y = b.sell ? BUTTON + 2 - 22 : -BUTTON - 2;
    pen.save();
    shadow(pen, u, 1, 4, 0.2);
    pen.beginPath();
    pen.roundRect(x, y, wide, 22, 11);
    pen.fillStyle = b.sell ? GREEN : GOLD;
    pen.fill();
    pen.restore();
    pen.fillStyle = '#fff';
    pen.textAlign = 'center';
    pen.fillText(b.price, x + wide / 2, y + 11.5);
  }

  // near the top or bottom of the ring above or below the button, elsewhere beside it (tagSide in ui/popover.ts)
  const beside = Math.abs(ox) >= 0.5;
  pen.textAlign = beside ? (ox > 0 ? 'left' : 'right') : 'center';
  label(pen, u, b.name, 11, beside ? Math.sign(ox) * (BUTTON + 12) : 0, beside ? 0 : Math.sign(oy) * (BUTTON + 13));
}
