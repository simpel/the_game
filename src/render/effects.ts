import { S } from '../core/state';
import type { Bullet, Effect, Point } from '../core/types';
import { ctx } from './canvas';
import { pen } from './pen';
import { drawn } from './recolor';
import { castShadow, circlePoints, DIR } from './shadows';

/** A missile's height over the ground: an arc, highest halfway, landing on its target. */
function missileHeight(b: Bullet): number {
  if (!('arc' in b) || !b.arc) return 0;
  const left = Math.hypot(b.target.x - b.x, b.target.y - b.y);
  const p = b.arc.flown / Math.max(1e-6, b.arc.flown + left);
  return 4 * b.arc.peak * p * (1 - p);
}

/**
 * The house's missiles, drawn abstract: a red bead with a light core, glowing as its thrust warms up, and a pale
 * streak behind it that stretches out as it speeds up. A small round shadow under it.
 */
const BEAD = 0.075;

/** Each missile's shadow on the ground. */
export function missileShadows(): void {
  for (const b of S.bullets) {
    if (!('arc' in b) || !b.arc) continue;
    const off = missileHeight(b) * 1.15 + 0.06;
    castShadow(circlePoints(b.x + DIR.x * off, b.y + DIR.y * off, BEAD, 10), 0.02);
  }
}

function drawMissile(b: Bullet): void {
  const y = b.y - missileHeight(b);
  const a = Math.atan2(b.target.y - b.y, b.target.x - b.x);
  const warm = 'warm' in b && b.warm ? b.warm : 0;
  // the streak: longer and bolder the faster it goes
  const len = Math.min(1.1, b.speed * 0.05);
  if (len > 0.04) {
    ctx.strokeStyle = 'rgba(224,90,71,.35)';
    ctx.lineWidth = BEAD * 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.x, y);
    ctx.lineTo(b.x - Math.cos(a) * len, y - Math.sin(a) * len);
    ctx.stroke();
  }
  // warming up: a soft glow round it that pulses
  if (warm > 0) {
    ctx.globalAlpha = 0.35 * (0.6 + 0.4 * Math.sin(S.time * 50));
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(b.x, y, BEAD * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = b.color;
  ctx.beginPath();
  ctx.arc(b.x, y, BEAD, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbfaf7';
  ctx.beginPath();
  ctx.arc(b.x, y, BEAD * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

/** Bullets and short-lived effects. */
export function drawShots(): void {
  ctx.lineCap = 'round';
  for (const b of S.bullets) {
    if ('arc' in b && b.arc) {
      drawMissile(b);
      continue;
    }
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(b.px, b.py);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A bolt's jagged way from end to end, off the straight line by up to `JAG` cells; it flickers to a new one as it ages. */
const JAG = 0.13;
export function boltPoints(f: Extract<Effect, { kind: 'bolt' }>): Point[] {
  const dx = f.x2 - f.x1;
  const dy = f.y2 - f.y1;
  const l = Math.hypot(dx, dy) || 1;
  const n = Math.max(3, Math.ceil(l / 0.22));
  const flick = Math.floor(f.t / 0.06);
  return Array.from({ length: n + 1 }, (_, i) => {
    const h = Math.sin(i * 127.1 + flick * 311.7 + f.x2 * 74.7 + f.y2 * 19.3) * 43758.5;
    const off = i === 0 || i === n ? 0 : ((h - Math.floor(h)) * 2 - 1) * JAG;
    return { x: f.x1 + (dx * i) / n - (dy / l) * off, y: f.y1 + (dy * i) / n + (dx / l) * off };
  });
}

/** Short-lived effects; `all` off: only the ones lying on the ground (beams and shards fly in scene.ts). */
export function drawEffects(all = true): void {
  for (const f of S.effects) {
    if (f.t < 0 || (!all && (f.kind === 'line' || f.kind === 'bolt' || f.kind === 'shard'))) continue;
    const k = f.t / f.life;
    switch (f.kind) {
      case 'line':
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        ctx.moveTo(f.x1, f.y1);
        ctx.lineTo(f.x2, f.y2);
        ctx.lineWidth = f.width;
        ctx.strokeStyle = drawn(f.color);
        ctx.stroke();
        break;
      case 'bolt':
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        for (const p of boltPoints(f)) ctx.lineTo(p.x, p.y);
        ctx.lineWidth = f.width;
        ctx.strokeStyle = drawn(f.color);
        ctx.stroke();
        break;
      case 'ring':
        const r = f.r0 + (f.r1 - f.r0) * (1 - Math.pow(1 - k, 2));
        pen.ring(f.x, f.y, r, 0.05, drawn(f.color), 1 - k);
        break;
      case 'shard':
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.fillStyle = drawn(f.color);
        ctx.fillRect(-f.size, -f.size * 0.6, f.size * 2, f.size * 1.2);
        ctx.restore();
        break;
      case 'pop':
        pen.ring(f.x, f.y, 0.12 + k * 0.35, 0.06 * (1 - k), drawn(f.color), 1 - k);
        break;
    }
    ctx.globalAlpha = 1;
  }
}
