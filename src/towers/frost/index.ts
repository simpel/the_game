import { S } from '../../core/state';
import { hurt } from '../../enemies/damage';
import type { TowerDef } from '../types';
import { hypot } from '../../core/dmath';

/** Frost: pulses, chilling and slowing everything in range. */
export const frost: TowerDef = {
  type: 'frost',
  name: 'Frost',
  desc: 'slows everything near',
  cost: 3,
  unlock: 3,
  shape: 'tri',
  color: '#4a90b8',
  range: 1.9,
  rate: 0.8,
  damage: 0.2,
  slow: 1.2,
  turret: false,
  threat: 0.4, // it barely kills, diggers don't mind it much
  act(t, stats) {
    if (t.cooldown > 0) return;
    let hit = false;
    for (const e of S.enemies)
      if (e.hp > 0 && hypot(e.x - t.x, e.y - t.y) < stats.range) {
        e.slow = stats.slow;
        hurt(e, stats.damage);
        hit = true;
      }
    if (!hit) return;
    t.cooldown = t.cooldownMax = 1 / stats.rate;
    t.kick = 1;
    S.effects.push({ kind: 'ring', x: t.x, y: t.y, r0: 0.3, r1: stats.range, color: this.color, t: 0, life: 0.5 });
  },
};
