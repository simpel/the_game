import { GUNNER_HIT } from '../../config/balance';
import { S } from '../../core/state';
import type { Tower } from '../../core/types';
import { disc } from '../shapes';
import type { EnemyDef } from '../types';
import { atan2, hypot } from '../../core/dmath';

const SHOT = { range: 2.6, every: 2.2, jam: 0.8 };

/** Shoots back: the nearest working tower loses health (and jams a moment); at 0 it breaks. */
export const gunner: EnemyDef = {
  type: 'gunner', color: '#c0603a', hp: 1.2, speed: 1, gap: 1, damage: 1, size: 1,
  name: 'gunners — they shoot your towers',
  intro: { tier: 6, weight: 1 },
  shape: disc(0.15),
  beforeMove(e, dt) {
    if (e.hp <= 0 || S.phase !== 'play') return;
    e.shootCooldown = (e.shootCooldown ?? SHOT.every * 0.5) - dt;
    let target: Tower | null = null;
    let best = SHOT.range;
    for (const t of S.towers) {
      if (t.hp <= 0) continue; // already down
      const d = hypot(t.x - e.x, t.y - e.y);
      if (d < best) {
        best = d;
        target = t;
      }
    }
    e.aim = target ? atan2(target.y - e.y, target.x - e.x) : e.angle;
    if (target && e.shootCooldown <= 0) {
      e.shootCooldown = SHOT.every;
      S.bullets.push({ x: e.x, y: e.y, px: e.x, py: e.y, speed: 7, color: this.color, done: false, target, jam: SHOT.jam, damage: GUNNER_HIT });
    }
  },
  drawOver(ctx, e) {
    if (e.hp <= 0) return;
    const a = e.aim ?? e.angle;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x + Math.cos(a) * 0.27, e.y + Math.sin(a) * 0.27);
    ctx.stroke();
  },
};
