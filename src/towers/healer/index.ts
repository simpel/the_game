import { PALETTE } from '../../config/palette';
import { S } from '../../core/state';
import type { TowerDef } from '../types';
import { hypot } from '../../core/dmath';

/**
 * Healer: shoots nothing; it pulses and gives health back to every hurt tower in range, broken ones too (they
 * fire again once they have any). Not torn-down gates: those are rebuilt, not healed. Upgrades: Reach (range),
 * Power (health per pulse), Velocity (pulses per second).
 */
export const healer: TowerDef = {
  type: 'healer',
  name: 'Healer',
  desc: 'heals towers near it',
  cost: 4,
  unlock: 7,
  shape: 'octa',
  color: '#5aa469',
  range: 2.2,
  rate: 0.5,
  damage: 1, // health given back per pulse, to each tower in range
  turret: false,
  threat: 0, // no danger to diggers
  upgradeText: { power: '+55% heal' },
  act(t, stats) {
    if (t.cooldown > 0) return;
    let healed = false;
    for (const o of S.towers) {
      if (o === t || o.hp >= o.maxHp || hypot(o.x - t.x, o.y - t.y) > stats.range) continue;
      if (o.type === 'gate' && (o.hp <= 0 || o.job?.rebuild)) continue;
      o.hp = Math.min(o.maxHp, o.hp + stats.damage);
      healed = true;
      S.effects.push({ kind: 'ring', x: o.x, y: o.y, r0: 0.25, r1: 0.6, color: PALETTE.goalReady, t: 0, life: 0.4 });
    }
    if (!healed) return; // nothing hurt in reach: wait, ready
    t.cooldown = t.cooldownMax = 1 / stats.rate;
    t.kick = 1;
    S.effects.push({ kind: 'ring', x: t.x, y: t.y, r0: 0.3, r1: stats.range, color: this.color, t: 0, life: 0.6 });
  },
};
