// Map overlays for building: build spots and range rings.
import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import type { Point, Tower } from '../core/types';
import { key } from '../core/util';
import { TOWERS } from '../towers';
import { depotStats, towerStats } from '../towers/stats';
import { view } from '../ui/view';
import { ctx } from './canvas';
import { cellOpen, tunnelSpot } from '../enemies/digger/tunnels';
import { gateSpot, standAt } from '../towers/gate';

export function drawBuildSpots(v0: Point, v1: Point): void {
  if (!view.edit) return;
  drawGateSpots();
  ctx.fillStyle = PALETTE.buildDot;
  for (let x = Math.floor(v0.x); x <= Math.ceil(v1.x); x++)
    for (let y = Math.floor(v0.y); y <= Math.ceil(v1.y); y++)
      if (S.buildSpots.has(key(x, y))) {
        ctx.beginPath();
        ctx.arc(x, y, 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
  drawSpotMark();
}

/** The spot whose build menu is open: a pulsing ring round it. */
function drawSpotMark(): void {
  const s = view.spot;
  if (!s) return;
  const at = s.gate ? standAt({ x: s.x, y: s.y, type: 'gate' }) : s;
  const pulse = 0.5 + 0.5 * Math.sin(S.clock * 4);
  ctx.strokeStyle = PALETTE.ink;
  ctx.globalAlpha = 0.45 + 0.3 * pulse;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.arc(at.x, at.y, 0.26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** A short bar across every free dug tunnel cell: where a gate can go. */
function drawGateSpots(): void {
  ctx.strokeStyle = 'rgba(111,120,133,0.55)';
  ctx.lineWidth = 0.07;
  ctx.lineCap = 'round';
  for (const t of S.tunnels)
    t.cells.forEach((c, i) => {
      if (!cellOpen(t, i) || !gateSpot(c.x, c.y)) return;
      const p = tunnelSpot(t, i);
      const nx = -Math.sin(p.angle) * 0.2;
      const ny = Math.cos(p.angle) * 0.2;
      ctx.beginPath();
      ctx.moveTo(p.x - nx, p.y - ny);
      ctx.lineTo(p.x + nx, p.y + ny);
      ctx.stroke();
    });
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
 * on the always-running clock, so it plays the same whether or not the game is paused.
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
 * Range of the picked tower or a just-placed tower; and of any tower upgrading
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
    } else if (S.clock < s.until) {
      const at = standAt(t);
      rangeRing(at.x, at.y, s.range, color, Math.min(1, (s.until - S.clock) * 2));
    }
  }
  const g = pickGrowth();
  if (p?.kind === 'depot') {
    const { fieldRange, guardRange } = depotStats();
    if (S.depot.upgrades.field) rangeRing(0, 0, fieldRange * g, PALETTE.slow); // the slow zone, stronger while picked
    if (S.depot.upgrades.guard) rangeRing(0, 0, guardRange * g, PALETTE.ink);
  } else if (p) {
    const at = standAt(p); // a gate stands on its tunnel's curve
    rangeRing(at.x, at.y, (reachSeen.get(p)?.range ?? towerStats(p).range) * g, TOWERS[p.type].color);
  }
  else if (view.focus && S.clock < view.focus.until) {
    const t = view.focus.tower;
    const at = standAt(t);
    rangeRing(at.x, at.y, towerStats(t).range, TOWERS[t.type].color, Math.min(1, (view.focus.until - S.clock) * 2));
  }
}
