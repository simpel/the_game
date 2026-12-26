import { S } from '../core/state';
import type { Point } from '../core/types';
import { GATE_SPAN, gateCell, gatePosts, gunMount } from '../towers/gate';
import { tunnelSpot } from '../enemies/digger/tunnels';
import { shown } from '../towers/branches';
import { ctx } from './canvas';
import { castShadow, circlePoints } from './shadows';
import type { TowerLook } from './towers';

export const METAL = '#7b8592';
export const METAL_SIDE = '#59616c';
export const BROKEN = '#a39d94';
export const TURRET = '#3f454e';

/** Where a gate stands and which way its tunnel runs there (a drag ghost off any tunnel: flat, facing right). */
export function gatePose(t: Pick<TowerLook, 'x' | 'y'>): { x: number; y: number; angle: number } {
  const g = gateCell(t as never);
  return g ? tunnelSpot(g.tunnel, g.i) : { x: t.x, y: t.y, angle: Math.PI / 2 }; // off any tunnel (a ghost, the tray): the wall lies flat
}

export const armorOf = (t: TowerLook): number => shown(t.upgrades?.armor ?? 0);
export const gunsOf = (t: TowerLook): number => shown(t.upgrades?.guns ?? 0);
/** Depth along the tunnel and full height: a bulkier, taller wall each Armor level. */
export const depthOf = (t: TowerLook): number => 0.3 + 0.04 * armorOf(t);
export const heightOf = (t: TowerLook): number => 0.2 + 0.05 * armorOf(t);
export const pillarR = (t: TowerLook): number => 0.17 + 0.012 * armorOf(t);
/** The lookout post: a round stem, a wider round deck on top; taller and broader per Guns level. */
export const stemR = (t: TowerLook): number => 0.12 + 0.012 * gunsOf(t);
export const deckR = (t: TowerLook): number => 0.22 + 0.025 * gunsOf(t);
export const postH = (t: TowerLook): number => 0.2 + 0.08 * gunsOf(t);
export const DECK = 0.05; // the deck's thickness

/** The height share drawn: it eases down a step per hit and back up when repaired (render-only). */
const sinkSeen = new WeakMap<object, number>();
export function standing(t: TowerLook): number {
  const real = t.maxHp ? Math.max(0, t.hp! / t.maxHp) : 1;
  const was = sinkSeen.get(t) ?? real;
  const now = was + (real - was) * 0.12;
  sinkSeen.set(t, now);
  return now;
}

/** Corners of a box centred at (x, y), turned by a, half sizes du along a and dv across. */
function box(x: number, y: number, a: number, du: number, dv: number): Point[] {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return [[-du, -dv], [du, -dv], [du, dv], [-du, dv]].map(([u, v]) => ({ x: x + u * ca - v * sa, y: y + u * sa + v * ca }));
}

function fillPoly(pts: Point[], dy: number): void {
  ctx.beginPath();
  pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y - dy) : ctx.moveTo(q.x, q.y - dy)));
  ctx.closePath();
  ctx.fill();
}

/** A raised block: its sides swept up in `side`, its top in `top`. */
function block(pts: Point[], h: number, side: string, top: string): void {
  ctx.fillStyle = side;
  for (let lift = 0; lift < h; lift += 0.02) fillPoly(pts, lift);
  ctx.fillStyle = top;
  fillPoly(pts, h);
}

function raisedDisc(x: number, y: number, r: number, h: number, side: string, top: string): void {
  ctx.fillStyle = side;
  for (let lift = 0; lift < h; lift += 0.02) {
    ctx.beginPath();
    ctx.arc(x, y - lift, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.arc(x, y - h, r, 0, Math.PI * 2);
  ctx.fill();
}

export function gateShadow(t: TowerLook, grow: number): void {
  const p = gatePose(t);
  const h = heightOf(t) * Math.max(0.15, standing(t));
  castShadow(box(p.x, p.y, p.angle, (depthOf(t) / 2) * grow, GATE_SPAN * grow), h * 3 * grow);
  for (const q of gatePosts(t)) castShadow(circlePoints(q.x, q.y, pillarR(t) * grow), (h + 0.08) * 3 * grow);
  if (gunsOf(t)) {
    const m = gunMount(t);
    castShadow(circlePoints(m.x, m.y, deckR(t) * grow), (postH(t) + DECK) * 3 * grow);
  }
}

/**
 * A gate: a bulky metal wall across the tunnel between two round pillars out past the tunnel's walls, its top
 * plated. Armor makes it deeper and taller. Like the house wall it stays whole and sinks a step per hit (height
 * = health share, eased); broken, it lies grey and low. It shudders when something runs into it. Guns put up a
 * freestanding lookout post beside it (round stem, round deck, turret), taller and with more barrels per level.
 */
export function drawGate(t: TowerLook, grow: number): void {
  const p = gatePose(t);
  const hit = t.hitAt == null ? 0 : Math.max(0, 1 - (S.clock - t.hitAt) / 0.3);
  const shudder = Math.sin(S.clock * 70) * 0.025 * hit;
  const broken = t.maxHp ? t.hp! <= 0 : false;
  const h = heightOf(t) * Math.max(0.15, standing(t));
  const side = broken ? BROKEN : METAL_SIDE;
  const top = broken ? BROKEN : METAL;

  const wall = () => {
    const x = p.x + shudder;
    const d = (depthOf(t) / 2) * grow;
    const s = GATE_SPAN * grow;
    const posts = gatePosts(t).map((q) => ({ x: q.x + shudder, y: q.y }));
    const back = posts[0].y < posts[1].y ? 0 : 1; // the pillar further up the screen goes first
    raisedDisc(posts[back].x, posts[back].y, pillarR(t) * grow, h + 0.08, side, top);
    block(box(x, p.y, p.angle, d, s), h, side, top);
    // plate seams across the top
    ctx.strokeStyle = broken ? '#8f8a82' : METAL_SIDE;
    ctx.lineWidth = 0.018;
    const ca = Math.cos(p.angle);
    const sa = Math.sin(p.angle);
    for (const v of [-s / 3, s / 3]) {
      const cx = x - sa * v;
      const cy = p.y + ca * v - h;
      ctx.beginPath();
      ctx.moveTo(cx - ca * d * 0.8, cy - sa * d * 0.8);
      ctx.lineTo(cx + ca * d * 0.8, cy + sa * d * 0.8);
      ctx.stroke();
    }
    raisedDisc(posts[1 - back].x, posts[1 - back].y, pillarR(t) * grow, h + 0.08, side, top);
  };
  const gun = () => {
    if (!gunsOf(t) || broken) return; // the wall torn down takes the gun with it, until repaired
    const m = gunMount(t);
    const x = m.x; // it stands on its own: it doesn't shudder with the wall
    const h = postH(t);
    // a lookout post: the stem, then the deck overhanging it, the turret on the deck. It keeps firing whatever
    // the wall's height, until the wall is down
    raisedDisc(x, m.y, stemR(t) * grow, h, METAL_SIDE, METAL_SIDE);
    raisedDisc(x, m.y - h, deckR(t) * grow, DECK, METAL_SIDE, METAL);
    drawTurret(x, m.y - h - DECK, t, gunsOf(t), grow);
  };
  // the further piece first
  if (gunsOf(t) && gunMount(t).y < p.y) {
    gun();
    wall();
  } else {
    wall();
    gun();
  }
}

/** The turret on the foundation: a dark dome with a light eye and one barrel per Guns level, turned to the target. */
function drawTurret(x: number, y: number, t: TowerLook, guns: number, grow: number): void {
  const ca = Math.cos(t.angle);
  const sa = Math.sin(t.angle);
  const dome = (0.12 + 0.02 * guns) * grow;
  const len = dome + 0.16 - 0.06 * t.kick; // recoil pulls the barrels in
  ctx.strokeStyle = TURRET;
  ctx.lineWidth = 0.055;
  ctx.lineCap = 'round';
  for (let k = 0; k < guns; k++) {
    const off = (k - (guns - 1) / 2) * 0.07; // side by side
    ctx.beginPath();
    ctx.moveTo(x - sa * off, y + ca * off);
    ctx.lineTo(x - sa * off + ca * len, y + ca * off + sa * len);
    ctx.stroke();
  }
  ctx.fillStyle = TURRET;
  ctx.beginPath();
  ctx.arc(x, y, dome, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbfaf7'; // a light eye, like the house gun
  ctx.beginPath();
  ctx.arc(x + ca * dome * 0.35, y + sa * dome * 0.35, dome * 0.32, 0, Math.PI * 2);
  ctx.fill();
}
