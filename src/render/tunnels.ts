import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import type { Point } from '../core/types';
import { cellOpen } from '../enemies/digger/tunnels';
import { ctx } from './canvas';

const FILL = 0.52;
const EDGE = 0.18; // edge band, both sides together
const SQUEEZE = 0.6; // share of the fill a fully worn tunnel loses
const SEAM = 0.26; // a collapsed stretch: the edges pressed shut

type Seg = { a: Point; b: Point; wear: number };

/** Strokes runs of segments as one path each (so joins stay round), at a width per run. */
function strokeRuns(segs: Seg[], width: (wear: number) => number, color: string): void {
  ctx.strokeStyle = color;
  for (let i = 0; i < segs.length; ) {
    let j = i;
    ctx.beginPath();
    ctx.moveTo(segs[i].a.x, segs[i].a.y);
    while (j < segs.length && segs[j].wear === segs[i].wear && (j === i || segs[j].a === segs[j - 1].b)) {
      ctx.lineTo(segs[j].b.x, segs[j].b.y);
      j++;
    }
    ctx.lineWidth = width(segs[i].wear);
    ctx.stroke();
    i = j;
  }
}

/**
 * Digger tunnels: the dug part is solid dirt, the planned part a pulsing dotted line. A quake squeezes the cells
 * in its reach narrower (the edge keeps its thickness, the dirt between shrinks), and a stretch worn through is
 * pressed shut into a seam until diggers dig it out; the rest of the tunnel stands. Stronger tunnels have thicker
 * walls. Same shapes throughout, only their size changes.
 */
export function drawTunnels(): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const t of S.tunnels) {
    const pts = t.points;
    const last = t.cells.length - 1;
    const open: Seg[] = [];
    const seam: Point[][] = [];
    const planned: Point[][] = [];
    // segment i runs from point i to i + 1 and is cell i (the last one, onto the road, goes with the last cell)
    for (let i = 0; i < pts.length - 1; i++) {
      const c = Math.min(i, last);
      const seg = { a: pts[i], b: pts[i + 1], wear: t.wear[c] ?? 0 };
      if (cellOpen(t, c)) open.push(seg);
      else if (i === t.dug && t.progress > 0) {
        // the dig front: dug part way
        const b = { x: seg.a.x + (seg.b.x - seg.a.x) * t.progress, y: seg.a.y + (seg.b.y - seg.a.y) * t.progress };
        open.push({ a: seg.a, b, wear: 0 });
        (t.rubble ? seam : planned).push([b, seg.b]);
      } else (t.rubble ? seam : planned).push([seg.a, seg.b]);
    }
    const edge = EDGE * (0.6 + 0.4 * Math.min(t.strength ?? 1, 4)); // stronger tunnels get thicker walls
    const fill = (wear: number) => FILL * (1 - SQUEEZE * wear);
    strokeRuns(open, (w) => fill(w) + edge, PALETTE.tunnelEdge);
    strokeRuns(open, fill, PALETTE.tunnelFill);
    if (seam.length) {
      ctx.lineWidth = SEAM;
      ctx.strokeStyle = PALETTE.tunnelEdge;
      ctx.beginPath();
      for (const [a, b] of seam) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
    if (planned.length) {
      ctx.setLineDash([0.05, 0.18]);
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = `rgba(154,123,85,${0.45 + 0.25 * Math.sin(S.time * 4)})`;
      ctx.beginPath();
      ctx.moveTo(planned[0][0].x, planned[0][0].y);
      for (const [, b] of planned) ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
