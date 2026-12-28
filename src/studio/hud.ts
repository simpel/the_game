// The game's buttons on a screenshot (game/Hud.tsx, #hud in style.css): leave, coins, wave, health, settings and the
// map or build switch, where and as large as the device shows them.
import { ChessRook, ChevronLeft, Map as MapIcon, Settings, type LucideIcon } from 'lucide-react';
import { LIVES } from '../config/balance';
import { PALETTE } from '../config/palette';
import type { Doc } from './doc';
import { formatOf } from './formats';
import { CARD, disc, drawIcon, GOLD, label, MUTED, shadow } from './paint';
import { FONT } from './title';

const R = 22; // half a button
const RED = '#e05a47';

/** Draws it into a picture `w` by `h`; only screenshots have it. */
export function drawHud(pen: CanvasRenderingContext2D, d: Doc, w: number, h: number): void {
  const f = formatOf(d.format);
  if (!f.screen || !d.ui.on) return;
  const u = (w / f.w) * f.screen.scale; // a point, as the device counts them
  const [W, H] = [w / u, h / u];
  const y = f.screen.top + R;
  const at = (x: number, yy: number, draw: () => void): void => {
    pen.save();
    pen.scale(u, u);
    pen.translate(x, yy);
    draw();
    pen.restore();
  };
  const plate = (color: string): void => {
    pen.save();
    shadow(pen, u, 2, 8, 0.1);
    disc(pen, R, color);
    pen.restore();
  };
  const round = (x: number, i: LucideIcon, px: number): void => at(x, y, () => (plate(CARD), drawIcon(pen, i, px, PALETTE.ink)));
  const dial = (x: number, n: number, name: string, fill: number, plain: string, track: string, ring: string, ink: string): void =>
    at(x, y, () => {
      plate(plain);
      Object.assign(pen, { lineWidth: 3, lineCap: 'round', strokeStyle: track });
      pen.beginPath();
      pen.arc(0, 0, 20, 0, 2 * Math.PI);
      pen.stroke();
      if (fill > 0) {
        pen.strokeStyle = ring;
        pen.beginPath();
        pen.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.min(1, fill) * 2 * Math.PI);
        pen.stroke();
      }
      Object.assign(pen, { font: `600 14px ${FONT}`, textAlign: 'center', textBaseline: 'middle', fillStyle: ink });
      pen.fillText(`${n}`, 0, 0.5);
      label(pen, u, name, 9, 0, R + 10.5);
    });

  round(20 + R, ChevronLeft, 24);
  round(W - 20 - R, Settings, 18);
  const mid = W / 2;
  dial(mid - 52, d.ui.coins, 'coins', 0.6, GOLD, 'rgba(255,255,255,.3)', '#fff', '#fff');
  dial(mid, d.ui.wave, 'wave', 0.7, CARD, 'rgba(217,165,49,.22)', GOLD, PALETTE.ink);
  dial(mid + 52, Math.ceil(d.house.health * LIVES), 'health', d.house.health, CARD, 'rgba(224,90,71,.16)', RED, PALETTE.ink);

  // the switch: on its lower half while building
  const build = d.dots || d.towers.some((t) => t.menu);
  at(W - 16 - 24, H / 2, () => {
    pen.save();
    shadow(pen, u, 2, 8, 0.1);
    pen.beginPath();
    pen.roundRect(-24, -44, 48, 88, 24);
    pen.fillStyle = CARD;
    pen.fill();
    pen.restore();
    for (const [i, side, on] of [[MapIcon, -20, !build], [ChessRook, 20, build]] as const) {
      pen.save();
      pen.translate(0, side);
      if (on) disc(pen, 20, PALETTE.ink);
      drawIcon(pen, i, 18, on ? '#fff' : MUTED);
      pen.restore();
    }
  });
}
