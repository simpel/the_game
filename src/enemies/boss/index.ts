import { emit } from '../../core/events';
import { S } from '../../core/state';
import { ring } from '../../sim/effects';
import { roundedBody } from '../shapes';
import type { EnemyDef } from '../types';

/** Every 10th upgrade brings one. Big, slow, armoured; worth coins and kills. */
export const boss: EnemyDef = {
  type: 'boss', color: '#8c3b4a', hp: 24, speed: 0.55, gap: 2, damage: 5, size: 2, armor: 0.6,
  shape: roundedBody(0.44, 0.4, 0.1),
  drawOver(ctx, e) {
    const r = 0.62 + 0.05 * Math.sin(e.age * 4);
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = 'rgba(140,59,74,.45)';
    ctx.setLineDash([0.14, 0.1]);
    ctx.beginPath();
    ctx.arc(e.x, e.y, r, e.age * 0.8, e.age * 0.8 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  },
  onDeath(e) {
    S.coins += 5;
    S.kills += 4;
    emit('banner', 'Boss down', '+5 coins');
    for (let i = 0; i < 3; i++) ring(e.x, e.y, 0.3, 1.5 + i * 0.7, this.color, 0.7, i * 0.12);
  },
};
