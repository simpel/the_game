import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import type { Point } from '../core/types';
import { cellOpen, tunnelCurve } from '../enemies/digger/tunnels';
import { curveAt } from '../geometry/polyline';
import { ctx } from './canvas';

export const TUNNEL_FILL = 0.52;
export const TUNNEL_EDGE = 0.18; // edge band, both sides together
export const DIRT = '#b09a76';
const FILL = TUNNEL_FILL;
const EDGE = TUNNEL_EDGE;
const SUB = 6; // curve points per cell

/** Stable pseudo-random 0..1 per (a, b), so the dirt and the rubble don't flicker. */
export const hash = (a: number, b: number): number => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** The curve of cell i from fraction f0 to f1, as points. */
function piece(c: Point[], i: number, f0 = 0, f1 = 1): Point[] {
  const out: Point[] = [];
  const steps = Math.max(1, Math.ceil(SUB * (f1 - f0)));
  for (let s = 0; s <= steps; s++) out.push(curveAt(c, i, f0 + ((f1 - f0) * s) / steps));
  return out;
}

type Piece = { i: number; f0: number; f1: number };

/** Strokes the pieces along the curve at one width (round joins and caps, so they meet seamlessly). */
function strokePieces(c: Point[], pieces: Piece[], width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const { i, f0, f1 } of pieces) {
    const pts = piece(c, i, f0, f1);
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

/**
 * Digger tunnels: a dug tunnel is a soft, winding band of dirt (walls, a lighter floor, a sparse speckle of
 * pebbles), the planned part a pulsing dotted line. They run under the road (drawn before it). Gates stand on
 * them (drawn with the towers).
 */
export function drawTunnels(): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const t of S.tunnels) {
    const c = tunnelCurve(t);
    const last = t.cells.length - 1;
    const seed = t.entry * 31 + t.exit * 7;
    const open: Piece[] = [];
    const planned: Point[] = [];
    // segment i runs from curve point i to i + 1 and is cell i (the last one, onto the road, goes with the last cell)
    for (let i = 0; i < c.length - 1; i++) {
      if (cellOpen(t, Math.min(i, last))) open.push({ i, f0: 0, f1: 1 });
      else if (i === t.dug && t.progress > 0) {
        open.push({ i, f0: 0, f1: t.progress }); // the dig front: dug part way
        planned.push(...piece(c, i, t.progress, 1));
      } else planned.push(...piece(c, i));
    }

    // walls, then the floor
    strokePieces(c, open, FILL + EDGE, PALETTE.tunnelEdge);
    strokePieces(c, open, FILL, PALETTE.tunnelFill);

    // the dirt: a few pebbles and short scratches along the floor, the same every frame
    ctx.fillStyle = ctx.strokeStyle = 'rgba(176,154,118,0.55)';
    ctx.lineWidth = 0.022;
    for (const r of open)
      for (let j = 0; j < 3; j++) {
        const f = (j + hash(seed + r.i, j)) / 3;
        if (f > r.f1) continue;
        const q = curveAt(c, r.i, f);
        const off = (hash(r.i, seed + j) - 0.5) * FILL * 0.6;
        const x = q.x + q.nx * off;
        const y = q.y + q.ny * off;
        if (hash(seed, r.i * 3 + j) < 0.55) {
          ctx.beginPath();
          ctx.arc(x, y, 0.016 + 0.012 * hash(j, r.i), 0, Math.PI * 2);
          ctx.fill();
        } else {
          const l = 0.035 + 0.025 * hash(r.i, j);
          ctx.beginPath();
          ctx.moveTo(x - q.tx * l, y - q.ty * l);
          ctx.lineTo(x + q.tx * l, y + q.ty * l);
          ctx.stroke();
        }
      }

    if (planned.length) {
      ctx.setLineDash([0.05, 0.18]);
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = `rgba(154,123,85,${0.45 + 0.25 * Math.sin(S.time * 4)})`;
      ctx.beginPath();
      ctx.moveTo(planned[0].x, planned[0].y);
      for (const p of planned.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

