import { roadLength } from '../../core/state';
import { placeOnPath } from '../movement';
import { spawnEnemy } from '../spawn';
import type { EnemyDef } from '../types';

const PIECES = 2;

/** Breaks into two minis when killed. */
export const split: EnemyDef = {
  type: 'split', color: '#3f8f86', hp: 1.3, speed: 1.1, gap: 0.9, damage: 1, size: 1,
  name: 'splitters — break in two',
  intro: { tier: 5, weight: 1 },
  shape(ctx) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.lineTo(Math.cos(a) * 0.18, Math.sin(a) * 0.18);
    }
    ctx.closePath();
  },
  onDeath(e) {
    for (let i = 0; i < PIECES; i++) {
      const m = spawnEnemy('mini', e.maxHp * 0.28, e.dist, 0.15);
      if (e.tunnel) {
        m.tunnel = e.tunnel;
        m.backing = e.backing;
        m.tunnelPos = Math.max(0, e.tunnelPos - (i ? 0.25 : 0));
      } else m.dist = Math.min(roadLength(), e.dist + (i ? 0.25 : 0));
      placeOnPath(m, 0, true);
    }
  },
};
