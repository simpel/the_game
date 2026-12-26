// Marks on the ground: discs, rings, bars and glows (ranges, build dots, progress, shockwaves). What draws them says
// what, this says where to: the 2D canvas (the flat map, icons), or the 3D ground (ground.ts), which swaps itself in.
import { ctx } from './canvas';

export interface Arc {
  /** Where it starts, and how far round it goes (clockwise on screen), in radians; a whole ring without. */
  from?: number;
  sweep?: number;
  /** Dashes: drawn and skipped length, in cells. */
  dash?: [number, number];
}
export interface Pen {
  disc(x: number, y: number, r: number, color: string, alpha?: number): void;
  ring(x: number, y: number, r: number, width: number, color: string, alpha?: number, arc?: Arc): void;
  /** A straight bar with round ends. */
  bar(x1: number, y1: number, x2: number, y2: number, width: number, color: string, alpha?: number): void;
  /** A soft disc: full out to `r0`, `mid` of that three quarters of the way on to `r1`, gone there. */
  glow(x: number, y: number, r0: number, r1: number, color: string, alpha: number, mid: number): void;
}

const hexAlpha = (color: string, a: number): string => color + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');

const onCanvas: Pen = {
  disc(x, y, r, color, alpha = 1) {
    ctx.fillStyle = hexAlpha(color, alpha);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  },
  ring(x, y, r, width, color, alpha = 1, { from = 0, sweep = Math.PI * 2, dash } = {}) {
    ctx.strokeStyle = hexAlpha(color, alpha);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(x, y, r, from, from + sweep);
    ctx.stroke();
    if (dash) ctx.setLineDash([]);
  },
  bar(x1, y1, x2, y2, width, color, alpha = 1) {
    ctx.strokeStyle = hexAlpha(color, alpha);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  },
  glow(x, y, r0, r1, color, alpha, mid) {
    const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    g.addColorStop(0, hexAlpha(color, alpha));
    g.addColorStop(0.75, hexAlpha(color, alpha * mid));
    g.addColorStop(1, hexAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r1, 0, Math.PI * 2);
    ctx.fill();
  },
};

export let pen: Pen = onCanvas;
/** Runs `draw` with its marks going to `other`. */
export function withPen(other: Pen, draw: () => void): void {
  const was = pen;
  pen = other;
  try {
    draw();
  } finally {
    pen = was;
  }
}
