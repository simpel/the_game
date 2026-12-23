import { S } from '../../core/state';
import { hurt } from '../../enemies/damage';
import type { TowerDef } from '../types';
import { hypot } from '../../core/dmath';

/**
 * Pulse: no aim, no shots. Every pulse hurts every enemy in range at once, so it shines where the road bunches
 * up (bends, crowds); a lone enemy gets the same hit as a whole swarm. Waits, ready, while nothing is in reach.
 */
export const pulse: TowerDef = {
  type: 'pulse',
  name: 'Pulse',
  desc: 'hurts everything near it',
  cost: 4,
  unlock: 7,
  shape: 'hex',
  color: '#d98aa6',
  range: 1.7,
  rate: 0.7,
  damage: 0.6,
  turret: false,
  shoots: true,
  threat: 0.9,
  act(t, stats) {
    if (t.cooldown > 0) return;
    let hit = false;
    for (const e of S.enemies)
      if (e.hp > 0 && hypot(e.x - t.x, e.y - t.y) < stats.range) {
        hurt(e, stats.damage, 'towers');
        hit = true;
      }
    if (!hit) return;
    t.cooldown = t.cooldownMax = 1 / stats.rate;
    t.kick = 1;
    S.effects.push({ kind: 'ring', x: t.x, y: t.y, r0: 0.3, r1: stats.range, color: this.color, t: 0, life: 0.45 });
  },
};
