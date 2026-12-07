import { S } from '../core/state';
import type { Tower } from '../core/types';
import { TOWERS } from './index';

/** A tower's live numbers: base × global perks × its own upgrades. */
export function towerStats(t: Pick<Tower, 'type'> & Partial<Pick<Tower, 'upgrades'>>) {
  const def = TOWERS[t.type];
  const u = t.upgrades ?? { reach: 0, power: 0, speed: 0 };
  return {
    range: def.range * S.mods.range * (1 + 0.16 * u.reach),
    rate: def.rate * S.mods.rate * Math.pow(1.3, u.speed),
    damage: def.damage * Math.pow(1.55, u.power),
    area: def.area ? def.area * (1 + 0.1 * u.power) : 0,
    slow: def.slow ? def.slow * (1 + 0.25 * u.power) : 0,
  };
}

/** The depot's guard gun shoots the closest enemy; its slow field slows everything near it. */
export function depotStats() {
  const u = S.depot.upgrades;
  return {
    guardRange: 2.3 + 0.45 * u.guard,
    guardDamage: 1.2 * Math.pow(1.6, u.guard - 1),
    guardRate: 1.4,
    fieldRange: u.field ? 1.4 + 0.5 * u.field : 0,
  };
}
