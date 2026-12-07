// Map overlays for building: build spots and range rings.
import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import type { Point } from '../core/types';
import { key } from '../core/util';
import { TOWERS } from '../towers';
import { depotStats, towerStats } from '../towers/stats';
import { draggingOnMap, view } from '../ui/view';
import { ctx } from './canvas';

export function drawBuildSpots(v0: Point, v1: Point): void {
  if (!draggingOnMap() && !view.edit) return;
  ctx.fillStyle = view.edit && view.mode === 'delete' && !view.drag ? PALETTE.deleteDot : PALETTE.buildDot;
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
  ctx.fillStyle = color + '14';
  ctx.fill();
  ctx.setLineDash([0.12, 0.12]);
  ctx.lineWidth = 0.04;
  ctx.strokeStyle = color + '88';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

/** Range of the picked tower, a just-placed tower, or the drag ghost. */
export function drawRanges(): void {
  const p = view.pick;
  if (p?.kind === 'depot') {
    if (S.depot.upgrades.guard) rangeRing(0, 0, depotStats().guardRange, PALETTE.ink);
  } else if (p) rangeRing(p.x, p.y, towerStats(p).range, TOWERS[p.type].color);
  else if (view.focus && S.clock < view.focus.until) {
    const t = view.focus.tower;
    rangeRing(t.x, t.y, towerStats(t).range, TOWERS[t.type].color, Math.min(1, (view.focus.until - S.clock) * 2));
  }
  const d = view.drag;
  if (d?.moving && d.cell) rangeRing(d.cell.x, d.cell.y, towerStats(d.from ?? { type: d.type }).range, TOWERS[d.type].color);
}
