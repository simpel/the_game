import type { EnemyDef } from '../types';

const REGEN = 0.07; // share of max hp healed per second

/** Heals over time. */
export const mend: EnemyDef = {
  type: 'mend', color: '#6aa56a', hp: 1.4, speed: 1.05, gap: 0.9, damage: 1, size: 1,
  name: 'menders — heal over time',
  intro: { tier: 7, weight: 1 },
  shape(ctx) {
    const a = 0.07;
    const b = 0.19;
    ctx.beginPath();
    for (const [x, y] of [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]])
      ctx.lineTo(x, y);
    ctx.closePath();
  },
  spin: (e) => e.age * 1.5,
  beforeMove(e, dt) {
    if (e.hp > 0) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * REGEN * dt);
  },
};
