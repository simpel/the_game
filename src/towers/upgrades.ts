import { PALETTE } from '../config/palette';
import { HEAL_COST, HEAL_LIVES, WALL_PER_LEVEL, WALL_REPAIR } from '../config/tuning';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Branch, Upgradable } from '../core/types';
import { BRANCH_MAX, upgradeTime } from './branches';
import { TOWERS } from './index';

const level = (t: Upgradable, b: Branch): number => (t.upgrades as Record<Branch, number>)[b];

/** The next level of a branch costs one coin more than the last: 1, 2, 3. */
export const upgradeCost = (t: Upgradable, b: Branch): number => level(t, b) + 1;

export function canUpgrade(t: Upgradable, b: Branch): boolean {
  return !t.job && level(t, b) < BRANCH_MAX && S.coins >= upgradeCost(t, b);
}

export function startUpgrade(t: Upgradable, b: Branch): boolean {
  if (!canUpgrade(t, b)) return false;
  const cost = upgradeCost(t, b);
  S.coins -= cost;
  t.spent += cost;
  const d = upgradeTime(t.level);
  t.job = { branch: b, left: d, duration: d };
  emit('changed');
  return true;
}

/** The house's heal: a few lives back for coins, any time it isn't at full lives. */
/** Whether the house or its wall has damage to heal. */
export const needsHeal = (): boolean => S.lives < S.maxLives || S.wall < S.wallMax;
export const canHeal = (): boolean => S.phase === 'play' && needsHeal() && S.coins >= HEAL_COST;

export function healDepot(): boolean {
  if (!canHeal()) return false;
  S.coins -= HEAL_COST;
  S.lives = Math.min(S.maxLives, Math.ceil(S.lives) + HEAL_LIVES);
  S.wall = Math.min(S.wallMax, S.wall + WALL_REPAIR);
  S.effects.push({ kind: 'ring', x: 0, y: 0, r0: 0.4, r1: 1.3, color: PALETTE.goalReady, t: 0, life: 0.5 });
  emit('healed');
  emit('changed');
  return true;
}

/** Advances an upgrade in progress; applies it when done. */
export function tickUpgrade(t: Upgradable, dt: number): void {
  if (!t.job) return;
  t.job.left -= dt;
  if (t.job.left > 0) return;
  const b = t.job.branch;
  t.job = null;
  (t.upgrades as Record<Branch, number>)[b]++;
  t.level++;
  t.born = S.clock;
  if (b === 'walls') {
    // a stronger wall, rebuilt whole
    S.wallMax += WALL_PER_LEVEL;
    S.wall = S.wallMax;
  }
  const color = t.kind === 'depot' ? PALETTE.ink : TOWERS[t.type].color;
  S.effects.push({ kind: 'ring', x: t.x, y: t.y, r0: 0.3, r1: 0.8, color, t: 0, life: 0.4 });
  emit('upgradeDone');
  emit('changed');
}
