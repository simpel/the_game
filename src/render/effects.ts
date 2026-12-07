import { S } from '../core/state';
import { ctx } from './canvas';

/** Bullets, lobbed shells and short-lived effects. */
export function drawShots(): void {
  ctx.lineCap = 'round';
  for (const b of S.bullets) {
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
  for (const s of S.shells) {
    const k = s.t / s.duration;
    const x = s.x0 + (s.x1 - s.x0) * k;
    const y = s.y0 + (s.y1 - s.y0) * k - Math.sin(k * Math.PI) * 0.6;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(x, y, 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawEffects(): void {
  for (const f of S.effects) {
    if (f.t < 0) continue;
    const k = f.t / f.life;
    ctx.globalAlpha = 1 - k;
    switch (f.kind) {
      case 'line':
        ctx.beginPath();
        ctx.moveTo(f.x1, f.y1);
        ctx.lineTo(f.x2, f.y2);
        ctx.lineWidth = f.width;
        ctx.strokeStyle = f.color;
        ctx.stroke();
        break;
      case 'ring':
        const r = f.r0 + (f.r1 - f.r0) * (1 - Math.pow(1 - k, 2));
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
        ctx.lineWidth = 0.05;
        ctx.strokeStyle = f.color;
        ctx.stroke();
        break;
      case 'shard':
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.fillStyle = f.color;
        ctx.fillRect(-f.size, -f.size * 0.6, f.size * 2, f.size * 1.2);
        ctx.restore();
        break;
      case 'pop':
        ctx.beginPath();
        ctx.arc(f.x, f.y, 0.12 + k * 0.35, 0, Math.PI * 2);
        ctx.lineWidth = 0.06 * (1 - k);
        ctx.strokeStyle = f.color;
        ctx.stroke();
        break;
    }
    ctx.globalAlpha = 1;
  }
}
