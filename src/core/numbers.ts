// The numbers a run is played with: the defaults (config/numbers.ts) with its set's changes over them (core/balance.ts).
// Rules code and the menus ask here, never the defaults.
import { ENEMY_NUMBERS, RULE_NUMBERS, TOWER_NUMBERS, type EnemyNumbers, type Rule, type TowerNumbers } from '../config/numbers';
import { S } from './state';
import type { EnemyType, TowerType } from './types';

/** A tower type's number in this run; 0 where it has none. */
export const towerNum = (type: TowerType, k: keyof TowerNumbers): number => S.tune.balance?.towers?.[type]?.[k] ?? TOWER_NUMBERS[type][k] ?? 0;
/** An enemy type's number in this run; 0 where it has none. */
export const enemyNum = (type: EnemyType, k: keyof EnemyNumbers): number => S.tune.balance?.enemies?.[type]?.[k] ?? ENEMY_NUMBERS[type][k] ?? 0;
export const rule = (k: Rule): number => S.tune.balance?.rules?.[k] ?? RULE_NUMBERS[k];
