// Map overlays for building: build spots and range rings.
import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import type { Point, Tower } from '../core/types';
import { key } from '../core/util';
import { TOWERS } from '../towers';
import { depotStats, towerStats } from '../towers/stats';
import { draggingOnMap, view } from '../ui/view';
import { ctx } from './canvas';

export function drawBuildSpots(v0: Point, v1: Point): void {
  if (!draggingOnMap() && !view.edit) return;
  ctx.fillStyle = PALETTE.buildDot;
  for (let x = Math.floor(v0.x); x <= Math.ceil(v1.x); x++)
    for (let y = Math.floor(v0.y); y <= Math.ceil(v1.y); y++)
      if (S.buildSpots.has(key(x, y))) {
        ctx.beginPath();
        ctx.arc(x, y, 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
}

function rangeRing(x: number, y: number, R: number, color: string, alpha = 1): void {
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fillStyle = color + '1f'; // fill only, no border: a touch stronger so the area still reads
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * The picked item's range grows out from its centre as soon as it is picked, while the camera travels,
 * on the always-running clock: the game is frozen while a menu is open.
 */
const GROW = 0.5;
const grown = { who: null as unknown, at: 0 };
function pickGrowth(): number {
  const p = view.pick;
  if (p !== grown.who) Object.assign(grown, { who: p, at: S.clock });
  const k = Math.min(1, (S.clock - grown.at) / GROW);
  return 1 - (1 - k) ** 3;
}

/** Per tower, the range as drawn (it eases to the real one, so a Reach upgrade grows visibly); render-only. */
const reachSeen = new WeakMap<Tower, { reach: number; range: number; until: number }>();

function shownRange(t: Tower) {
  const real = towerStats(t).range;
  let s = reachSeen.get(t);
  if (!s) reachSeen.set(t, (s = { reach: t.upgrades.reach, range: real, until: 0 }));
  if (t.upgrades.reach > s.reach) s.until = S.clock + 1.8; // just upgraded: show the ring growing
  s.reach = t.upgrades.reach;
  s.range += (real - s.range) * 0.1;
  return s;
}

/**
 * Range of the picked tower, a just-placed tower, or the drag ghost; and of any tower upgrading
 * Reach: while it works, its next range shows as a pulsing outline, then the ring grows into it.
 */
export function drawRanges(): void {
  const p = view.pick;
  for (const t of S.towers) {
    const s = shownRange(t);
    if (t === p) continue;
    const color = TOWERS[t.type].color;
    if (t.job?.branch === 'reach') {
      rangeRing(t.x, t.y, s.range, color, 0.8);
      const next = towerStats({ ...t, upgrades: { ...t.upgrades, reach: t.upgrades.reach + 1 } }).range;
      ctx.globalAlpha = 0.45 + 0.35 * Math.sin(S.clock * 5);
      ctx.beginPath();
      ctx.arc(t.x, t.y, next, 0, Math.PI * 2);
      ctx.setLineDash([0.06, 0.14]);
      ctx.lineWidth = 0.035;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    } else if (S.clock < s.until) rangeRing(t.x, t.y, s.range, color, Math.min(1, (s.until - S.clock) * 2));
  }
  const g = pickGrowth();
  if (p?.kind === 'depot') {
    const { fieldRange, guardRange } = depotStats();
    if (S.depot.upgrades.field) rangeRing(0, 0, fieldRange * g, PALETTE.slow); // the slow zone, stronger while picked
    if (S.depot.upgrades.guard) rangeRing(0, 0, guardRange * g, PALETTE.ink);
  } else if (p) rangeRing(p.x, p.y, (reachSeen.get(p)?.range ?? towerStats(p).range) * g, TOWERS[p.type].color);
  else if (view.focus && S.clock < view.focus.until) {
    const t = view.focus.tower;
    rangeRing(t.x, t.y, towerStats(t).range, TOWERS[t.type].color, Math.min(1, (view.focus.until - S.clock) * 2));
  }
  const d = view.drag;
  if (d?.moving && d.cell) rangeRing(d.cell.x, d.cell.y, towerStats(d.from ?? { type: d.type }).range, TOWERS[d.type].color);
}
