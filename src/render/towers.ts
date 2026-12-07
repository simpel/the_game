import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import type { Tower } from '../core/types';
import { TOWERS } from '../towers';
import type { TowerShape } from '../towers/types';
import { ctx } from './canvas';

function shapePath(shape: TowerShape, x: number, y: number, r: number): void {
  ctx.beginPath();
  switch (shape) {
    case 'circle':
      ctx.arc(x, y, r, 0, Math.PI * 2);
      break;
    case 'square': {
      const q = r * 0.88;
      ctx.roundRect(x - q, y - q, q * 2, q * 2, r * 0.22);
      break;
    }
    case 'tri':
      ctx.moveTo(x, y - r * 1.1);
      ctx.lineTo(x + r * 1.05, y + r * 0.75);
      ctx.lineTo(x - r * 1.05, y + r * 0.75);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(x, y - r * 1.15);
      ctx.lineTo(x + r * 1.15, y);
      ctx.lineTo(x, y + r * 1.15);
      ctx.lineTo(x - r * 1.15, y);
      ctx.closePath();
      break;
    case 'octa':
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * (Math.PI / 4);
        ctx.lineTo(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05);
      }
      ctx.closePath();
      break;
  }
}

/** Fields the drawing needs; a drag ghost passes a partial tower. */
export type TowerLook = Pick<Tower, 'type' | 'x' | 'y' | 'level' | 'kick' | 'angle' | 'born'> & Partial<Pick<Tower, 'jam' | 'job'>>;

export function drawTower(t: TowerLook): void {
  const def = TOWERS[t.type];
  const age = S.clock - t.born;
  const pop = age < 0.3 ? 1 - Math.pow(1 - age / 0.3, 3) + Math.sin((age / 0.3) * Math.PI) * 0.15 : 1;
  const k = t.kick;
  const ca = Math.cos(t.angle);
  const sa = Math.sin(t.angle);
  const r = 0.3 * pop * (1 + 0.04 * (t.level - 1)) * (def.turret ? 1 : 1 + 0.18 * k);
  // recoil: a turret's body kicks back
  const x = t.x - (def.turret ? ca * k * 0.06 : 0);
  const y = t.y - (def.turret ? sa * k * 0.06 : 0);

  ctx.fillStyle = 'rgba(58,50,40,.1)';
  shapePath(def.shape, x, y + 0.06, r);
  ctx.fill();
  ctx.fillStyle = def.color;
  shapePath(def.shape, x, y, r);
  ctx.fill();

  ctx.fillStyle = PALETTE.road;
  ctx.beginPath();
  if (def.turret) ctx.arc(x + ca * r * 0.42 * (1 - 0.35 * k), y + sa * r * 0.42 * (1 - 0.35 * k), r * 0.26, 0, Math.PI * 2);
  else ctx.arc(x, y + (def.shape === 'tri' ? r * 0.15 : 0), r * 0.22, 0, Math.PI * 2);
  ctx.fill();

  if (k > 0.55 && def.turret) {
    ctx.globalAlpha *= k;
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(t.x + ca * (r + 0.1), t.y + sa * (r + 0.1), 0.08 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha /= k;
  }
  if (t.jam > 0) {
    ctx.globalAlpha *= 0.55;
    ctx.fillStyle = '#8a857d';
    shapePath(def.shape, x, y, r);
    ctx.fill();
    ctx.globalAlpha /= 0.55;
  }
  if (t.job) drawProgressRing(t.x, t.y, r + 0.11, 1 - t.job.left / t.job.duration, def.color);
  for (let i = 1; i < t.level; i++) {
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(t.x + (i - t.level / 2) * 0.11, t.y + r + 0.2, 0.032, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Upgrade progress, filling clockwise from the top. */
export function drawProgressRing(x: number, y: number, R: number, f: number, color: string): void {
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = 'rgba(58,50,40,.1)';
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2);
  ctx.stroke();
}
