import { DEPOT_RADIUS } from "../config/balance";
import { S } from "../core/state";
import type { Tower } from "../core/types";
import { TOWERS } from "./index";
import { ipow } from "../core/dmath";
import { SHOWN_MAX } from "./branches";

/** A tower's live numbers: base × global perks × its own upgrades. */
export function towerStats(
  t: Pick<Tower, "type"> & Partial<Pick<Tower, "upgrades">>,
) {
  const def = TOWERS[t.type];
  const u = t.upgrades ?? { reach: 0, power: 0, speed: 0, armor: 0, guns: 0 };
  if (t.type === "gate") {
    // a gate shoots only once it has guns: a little further and harder each level
    const g = u.guns ?? 0;
    return {
      range: g ? 1.8 + 0.45 * g : 0,
      rate: 1.5,
      damage: g ? 0.8 * ipow(1.5, g - 1) : 0,
      area: 0,
      slow: 0,
    };
  }
  return {
    range: def.range * (1 + 0.16 * u.reach),
    rate: def.rate * ipow(1.3, u.speed),
    damage: def.damage * ipow(1.55, u.power),
    area: def.area ? def.area * (1 + 0.1 * u.power) : 0,
    slow: def.slow ? def.slow * (1 + 0.25 * u.power) : 0,
  };
}

/** The slow field's radius at a Field level (0 = none). */
export const fieldRangeAt = (level: number): number =>
  level ? DEPOT_RADIUS + 0.8 + 0.5 * level : 0;

/** The guard gun's radius at a level: wider each level (shots start at its edge). */
export const guardBarrel = (level: number): number =>
  0.14 + 0.035 * (Math.min(SHOWN_MAX, Math.max(1, level)) - 1);

/** The depot's guard gun shoots the closest enemy; its slow field slows everything near it. */
export function depotStats() {
  const u = S.depot.upgrades;
  return {
    guardRange: DEPOT_RADIUS + 1.5 + 0.45 * u.guard,
    guardDamage: 1.2 * ipow(1.6, u.guard - 1),
    guardRate: 1.4,
    guardBarrel: guardBarrel(u.guard),
    fieldRange: fieldRangeAt(u.field),
  };
}
