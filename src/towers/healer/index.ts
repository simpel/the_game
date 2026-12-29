import { PALETTE } from '../../config/palette';
import { S } from '../../core/state';
import { upBy } from '../branches';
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
  shape: 'octa',
  color: '#5aa469',
  turret: false,
  threat: 0, // no danger to diggers
  upgradeText: { get power() { return `${upBy('powerUp')} heal`; } },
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
