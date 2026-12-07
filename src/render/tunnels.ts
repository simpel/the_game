import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import { ctx } from './canvas';

/** Digger tunnels: the dug part is solid dirt, the planned part a pulsing dotted line. */
export function drawTunnels(): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const t of S.tunnels) {
    const pts = t.points;
    const n = t.done ? pts.length - 1 : t.dug;
    if (n > 0)
      for (const [width, color] of [[0.7, PALETTE.tunnelEdge], [0.52, PALETTE.tunnelFill]] as const) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i <= n; i++) ctx.lineTo(pts[i].x, pts[i].y);
        const next = pts[n + 1];
        if (!t.done && t.progress > 0 && next)
          ctx.lineTo(pts[n].x + (next.x - pts[n].x) * t.progress, pts[n].y + (next.y - pts[n].y) * t.progress);
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    if (!t.done) {
      ctx.setLineDash([0.05, 0.18]);
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = `rgba(154,123,85,${0.45 + 0.25 * Math.sin(S.time * 4)})`;
      ctx.beginPath();
      ctx.moveTo(pts[n].x, pts[n].y);
      for (let i = n + 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
