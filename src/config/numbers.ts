// The game's tunable numbers, as plain data: what each tower costs and does, how strong each enemy is, and the house's
// upgrades. These are the defaults; the live set can change them from one season to the next (core/numbers.ts,
// docs/balance.md), so rules code never reads them here: it asks `towerNum`, `enemyNum` and `rule`.
import type { EnemyType, TowerType } from '../core/types';
import {
  HEAL_COST, HEALTH_UP, HELI_AMMO, HELI_FUEL, HELI_HP, HELI_LAUNCH, HELI_REBUILD, HELI_SPEED, HELIPAD_COST, MISSILE_DAMAGE, MISSILE_GROWTH,
  UPGRADE_GROWTH, WALL_PER_LEVEL,
} from './balance';

export interface TowerNumbers {
  /** Coins to build one. */
  cost: number;
  /** Coins to unlock it, once per run, before it can be built (towers/unlocks.ts); none: open from the start. */
  unlock?: number;
  /** Cells. */
  range?: number;
  /** Shots (or pulses) per second. */
  rate?: number;
  /** Health a shot takes; the Healer's: health a pulse gives back. */
  damage?: number;
  /** Seconds of slow a hit leaves. */
  slow?: number;
}

export const TOWER_NUMBERS: Record<TowerType, TowerNumbers> = {
  gun: { cost: 2, range: 2.6, rate: 1.6, damage: 1 },
  frost: { cost: 3, unlock: 3, range: 1.9, rate: 0.8, damage: 0.2, slow: 1.2 },
  long: { cost: 4, unlock: 5, range: 5, rate: 0.35, damage: 5 },
  pulse: { cost: 4, unlock: 7, range: 1.7, rate: 0.7, damage: 0.6 },
  healer: { cost: 4, unlock: 7, range: 2.2, rate: 0.5, damage: 1 },
  gate: { cost: 3 }, // it shoots only with guns (towers/stats.ts)
};

export interface EnemyNumbers {
  /** × the wave's base health. */
  hp: number;
  /** Cells per second. */
  speed: number;
  /** Lives taken at the house (× HIT_SCALE). */
  damage: number;
  /** Flat damage reduction (scaled by level). */
  armor?: number;
}

export const ENEMY_NUMBERS: Record<EnemyType, EnemyNumbers> = {
  grunt: { hp: 1, speed: 1.25, damage: 1 },
  fast: { hp: 0.6, speed: 2.1, damage: 1 },
  swarm: { hp: 0.28, speed: 1.7, damage: 1 },
  armor: { hp: 1.5, speed: 1, damage: 2, armor: 1 },
  tank: { hp: 4, speed: 0.8, damage: 3 },
  split: { hp: 1.3, speed: 1.1, damage: 1 },
  mend: { hp: 1.4, speed: 1.05, damage: 1 },
  mini: { hp: 0.3, speed: 1.6, damage: 1 },
  boss: { hp: 24, speed: 0.55, damage: 5, armor: 0.6 },
  gunner: { hp: 1.2, speed: 1, damage: 1 },
  digger: { hp: 0.5, speed: 0.95, damage: 1 },
};

/** Upgrades and the house. */
export const RULE_NUMBERS = {
  /** × a branch's price per level it has. */
  upgradeGrowth: UPGRADE_GROWTH,
  /** What a level of Reach, Power and Velocity adds: Reach that share of the base, the others compounding. */
  reachUp: 0.16,
  powerUp: 0.55,
  speedUp: 0.3,
  healCost: HEAL_COST,
  healthUp: HEALTH_UP,
  wallPerLevel: WALL_PER_LEVEL,
  missileDamage: MISSILE_DAMAGE,
  missileGrowth: MISSILE_GROWTH,
  helipadCost: HELIPAD_COST,
  heliLaunch: HELI_LAUNCH,
  heliRebuild: HELI_REBUILD,
  heliDamage: 4,
  heliRate: 3,
  heliAmmo: HELI_AMMO,
  heliFuel: HELI_FUEL,
  heliHp: HELI_HP,
  heliSpeed: HELI_SPEED,
};
export type Rule = keyof typeof RULE_NUMBERS;
