import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import type { Point, Tower } from '../core/types';
import { TOWERS } from '../towers';
import type { TowerShape } from '../towers/types';
import { SHOWN_MAX, shown } from '../towers/branches';
import { ctx } from './canvas';
import { drawGate, gatePose, gateShadow } from './gate';
import { pen } from './pen';
import { castShadow, circlePoints } from './shadows';

/** Adds the outline to the path (a new path unless `begin` is off, so sweeps can be unioned into one fill). */
function shapePath(shape: TowerShape, x: number, y: number, r: number, begin = true): void {
  if (begin) ctx.beginPath();
  switch (shape) {
    case 'circle':
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
      break;
    case 'tri':
      ctx.moveTo(x, y - r * 1.1);
      ctx.lineTo(x + r * 1.05, y + r * 0.75);
      ctx.lineTo(x - r * 1.05, y + r * 0.75);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(x, y - r * 1.15);
      ctx.lineTo(x + r * 1.15, y);
      ctx.lineTo(x, y + r * 1.15);
      ctx.lineTo(x - r * 1.15, y);
      ctx.closePath();
      break;
    case 'octa':
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * (Math.PI / 4);
        (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05);
      }
      ctx.closePath();
      break;
    case 'hex':
      for (let i = 0; i < 6; i++) {
        const a = i * (Math.PI / 3);
        (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08);
      }
      ctx.closePath();
      break;
  }
}

/** Fields the drawing needs; a drag ghost passes a partial tower. */
export type TowerLook = Pick<Tower, 'type' | 'x' | 'y' | 'level' | 'kick' | 'angle' | 'born'> & Partial<Pick<Tower, 'jam' | 'job' | 'upgrades' | 'hp' | 'maxHp' | 'hitAt'>>;

/** Pop-in on placing (on the always-running clock, so it plays while paused). */
export const popIn = (t: TowerLook): number => {
  const age = (S ? S.clock : Infinity) - t.born; // no game yet (an icon on a screen opened first): fully in
  return age < 0.3 ? 1 - Math.pow(1 - age / 0.3, 3) + Math.sin((age / 0.3) * Math.PI) * 0.15 : 1;
};

/** Body radius: grows a little per level; non-turrets swell when they fire. */
export const bodyRadius = (t: TowerLook): number =>
  0.3 * popIn(t) * (1 + 0.04 * (Math.min(t.level, 3 * SHOWN_MAX + 1) - 1)) * (TOWERS[t.type].turret ? 1 : 1 + 0.18 * t.kick);

/** A tower's long shadow: taller with each level. */
export function towerShadow(t: TowerLook): void {
  if (t.type === 'gate') return gateShadow(t, popIn(t));
  const r = bodyRadius(t);
  const floors = 1 + shown(t.upgrades && 'power' in t.upgrades ? t.upgrades.power : 0);
  castShadow(shapePoints(TOWERS[t.type].shape, t.x, t.y, r), (0.45 + 0.07 * (Math.min(t.level, 3 * SHOWN_MAX + 1) - 1) + 0.1 * (floors - 1)) * popIn(t));
}

/** The same outlines as shapePath, as points (for shadows). */
export function shapePoints(shape: TowerShape, x: number, y: number, r: number): Point[] {
  const P = (px: number, py: number): Point => ({ x: x + px * r, y: y + py * r });
  switch (shape) {
    case 'circle':
      return circlePoints(x, y, r);
    case 'tri':
      return [P(0, -1.1), P(1.05, 0.75), P(-1.05, 0.75)];
    case 'diamond':
      return [P(0, -1.15), P(1.15, 0), P(0, 1.15), P(-1.15, 0)];
    case 'octa':
      return Array.from({ length: 8 }, (_, i) => P(Math.cos((i + 0.5) * (Math.PI / 4)) * 1.05, Math.sin((i + 0.5) * (Math.PI / 4)) * 1.05));
    case 'hex':
      return Array.from({ length: 6 }, (_, i) => P(Math.cos(i * (Math.PI / 3)) * 1.08, Math.sin(i * (Math.PI / 3)) * 1.08));
    default:
      return circlePoints(x, y, r);
  }
}

/** Height of one floor on screen, and how much smaller each floor up is. */
const FLOOR = 0.08;
export const FLOOR_SHRINK = 0.13;

/** When each tower last gained a floor (S.clock), for the grow-in; render-only. */
const floorSeen = new WeakMap<object, { floors: number; at: number }>();

/** How far the newest floor has grown in, 0 → 1. */
export function floorGrowth(t: TowerLook, floors: number): number {
  const seen = floorSeen.get(t);
  if (!seen) {
    floorSeen.set(t, { floors, at: -9 });
    return 1;
  }
  if (floors > seen.floors) seen.at = S.clock;
  seen.floors = floors;
  const k = Math.min(1, (S.clock - seen.at) / 0.5);
  return 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); // back-out: rises, overshoots a touch, settles
}

/** Darker shade of a #rrggbb colour, for a floor's sides. */
const shade = (hex: string, f: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.round(((n >> s) & 255) * f);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

/**
 * A tower is a stack of floors like the house: the ground floor, plus one per Power level, each a
 * little smaller. Each floor is its darker side, then its top raised by FLOOR. A new floor grows in.
 */
export function drawTower(t: TowerLook): void {
  const def = TOWERS[t.type];
  if (t.type === 'gate') {
    drawGate(t, popIn(t));
    drawTowerFoot(t);
    return;
  }
  const k = t.kick;
  const ca = Math.cos(t.angle);
  const sa = Math.sin(t.angle);
  const floors = 1 + shown(t.upgrades && 'power' in t.upgrades ? t.upgrades.power : 0);
  const grow = floorGrowth(t, floors);
  const r0 = bodyRadius(t);
  // recoil: a turret's body kicks back
  const x = t.x - (def.turret ? ca * k * 0.06 : 0);
  let y = t.y - (def.turret ? sa * k * 0.06 : 0);
  let r = r0;
  const side = shade(def.color, 0.78);
  for (let f = 0; f < floors; f++) {
    const newest = f === floors - 1 && f > 0;
    const h = FLOOR * (newest ? grow : 1);
    const rf = r0 * (1 - FLOOR_SHRINK * f) * (newest ? 0.7 + 0.3 * grow : 1);
    ctx.fillStyle = side;
    ctx.beginPath();
    for (let d = 0; d < h; d += 0.02) shapePath(def.shape, x, y - d, rf, false); // the side: the floor's outline swept up to its top
    ctx.fill();
    y -= h;
    ctx.fillStyle = def.color;
    shapePath(def.shape, x, y, rf);
    ctx.fill();
    r = rf;
  }

  if (t.type === 'tesla') {
    // its coil, from above: a ring round the light
    ctx.strokeStyle = PALETTE.road;
    ctx.lineWidth = r * 0.13;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.road;
  ctx.beginPath();
  if (def.turret) ctx.arc(x + ca * r * 0.42 * (1 - 0.35 * k), y + sa * r * 0.42 * (1 - 0.35 * k), r * 0.26, 0, Math.PI * 2);
  else ctx.arc(x, y + (def.shape === 'tri' ? r * 0.15 : 0), r * 0.22, 0, Math.PI * 2);
  ctx.fill();

  if (k > 0.55 && def.turret) {
    ctx.globalAlpha *= k;
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(x + ca * (r + 0.1), y + sa * (r + 0.1), 0.08 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha /= k;
  }
  // damage greys the tower over as health drops; broken, it is almost all grey
  const hurt = t.maxHp ? 1 - t.hp! / t.maxHp : 0;
  if (hurt > 0) {
    const a = t.hp! <= 0 ? 0.75 : 0.12 + 0.4 * hurt;
    ctx.globalAlpha *= a;
    ctx.fillStyle = '#8a857d';
    shapePath(def.shape, x, y, r);
    ctx.fill();
    ctx.globalAlpha /= a;
  }
  if (t.jam! > 0) {
    ctx.globalAlpha *= 0.55;
    ctx.fillStyle = '#8a857d';
    shapePath(def.shape, x, y, r);
    ctx.fill();
    ctx.globalAlpha /= 0.55;
  }
  drawTowerFoot(t, r);
}

/** What lies on the ground round a tower: the running upgrade's ring and a pip per upgrade. `r`: its top floor's radius. */
export function drawTowerFoot(t: TowerLook, r = bodyRadius(t)): void {
  const color = TOWERS[t.type].color;
  const done = t.job ? 1 - t.job.left / t.job.duration : 0;
  if (t.type === 'gate') {
    const p = gatePose(t);
    if (t.job) drawProgressRing(p.x, p.y, 0.62, done, color);
    return;
  }
  // clear of the widest floor and the diamond's points
  if (t.job) drawProgressRing(t.x, t.y, bodyRadius(t) * 1.2 + 0.14, done, color);
  const pips = Math.min(t.level, 10); // one pip per upgrade, up to nine in a row
  for (let i = 1; i < pips; i++) pen.disc(t.x + (i - pips / 2) * 0.11, t.y + r + 0.2, 0.032, PALETTE.ink);
}

/** Upgrade progress, filling clockwise from the top. */
function drawProgressRing(x: number, y: number, R: number, f: number, color: string): void {
  pen.ring(x, y, R, 0.035, '#3a3228', 0.1);
  if (f > 0) pen.ring(x, y, R, 0.035, color, 1, { from: -Math.PI / 2, sweep: Math.min(1, f) * Math.PI * 2 });
}
