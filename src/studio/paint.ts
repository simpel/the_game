// What the game's buttons are drawn with on a picture (menu.ts, hud.ts): the same colours, icons and labels as style.css.
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ChessRook, ChevronLeft, Heart, Map as MapIcon, Settings, X, type LucideIcon } from 'lucide-react';
import { PALETTE } from '../config/palette';
import { BRANCH_ICONS } from '../ui/icons';
import { FONT } from './title';

export const [CARD, MUTED, GOLD] = ['#fbfaf7', '#a39a8f', '#d9a531'];

/** An icon's lines on its 24 by 24 grid, read off what lucide renders. */
function linesOf(icon: LucideIcon): Path2D {
  const box = document.createElement('div');
  const root = createRoot(box);
  flushSync(() => root.render(createElement(icon)));
  const all = new Path2D();
  for (const el of box.querySelectorAll('path, circle')) {
    const n = (k: string): number => +el.getAttribute(k)!;
    if (el.tagName === 'path') all.addPath(new Path2D(el.getAttribute('d')!));
    else {
      const ring = new Path2D();
      ring.arc(n('cx'), n('cy'), n('r'), 0, 2 * Math.PI);
      all.addPath(ring);
    }
  }
  root.unmount();
  return all;
}
// read as this file loads: React renders nothing at once while it is drawing the page itself
const ICONS = new Map([ChessRook, ChevronLeft, Heart, MapIcon, Settings, X, ...(['reach', 'power', 'speed'] as const).map((b) => BRANCH_ICONS[b][1])].map((i) => [i, linesOf(i)]));

/** An icon `px` wide round (0, 0). */
export function drawIcon(pen: CanvasRenderingContext2D, i: LucideIcon, px: number, color: string, filled = false): void {
  pen.save();
  pen.scale(px / 24, px / 24);
  pen.translate(-12, -12);
  Object.assign(pen, { strokeStyle: color, fillStyle: color, lineWidth: 2, lineCap: 'round', lineJoin: 'round' });
  const lines = ICONS.get(i)!;
  if (filled) pen.fill(lines);
  pen.stroke(lines);
  pen.restore();
}

export function disc(pen: CanvasRenderingContext2D, r: number, fill: string): void {
  pen.beginPath();
  pen.arc(0, 0, r, 0, 2 * Math.PI);
  pen.fillStyle = fill;
  pen.fill();
}
/** Shadows don't scale with the canvas. */
export function shadow(pen: CanvasRenderingContext2D, u: number, y: number, blur: number, alpha: number): void {
  Object.assign(pen, { shadowColor: `rgba(60,50,40,${alpha})`, shadowOffsetY: y * u, shadowBlur: blur * u });
}

/** A small label with a halo of the ground's colour, so it reads over the road. */
export function label(pen: CanvasRenderingContext2D, u: number, text: string, px: number, x: number, y: number): void {
  pen.save();
  pen.font = `600 ${px}px ${FONT}`;
  pen.letterSpacing = `${0.12 * px}px`;
  pen.textBaseline = 'middle';
  pen.fillStyle = '#7d746a';
  for (const blur of [8, 4, 2]) {
    Object.assign(pen, { shadowColor: PALETTE.ground, shadowBlur: blur * u });
    pen.fillText(text.toUpperCase(), x, y);
  }
  pen.restore();
}
