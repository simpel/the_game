import { PALETTE } from '../config/palette';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Branch, Upgradable } from '../core/types';
import { BRANCH_MAX, UPGRADE_COST, upgradeTime } from './branches';
import { TOWERS } from './index';

const level = (t: Upgradable, b: Branch): number => (t.upgrades as Record<Branch, number>)[b];

export function canUpgrade(t: Upgradable, b: Branch): boolean {
  return !t.job && level(t, b) < BRANCH_MAX && S.coins >= UPGRADE_COST;
}

export function startUpgrade(t: Upgradable, b: Branch): boolean {
  if (!canUpgrade(t, b)) return false;
  S.coins -= UPGRADE_COST;
  t.spent += UPGRADE_COST;
  const d = upgradeTime(t.level);
  t.job = { branch: b, left: d, duration: d };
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
    S.maxLives += 4;
    S.lives += 4;
  }
  const color = t.kind === 'depot' ? PALETTE.ink : TOWERS[t.type].color;
  S.effects.push({ kind: 'ring', x: t.x, y: t.y, r0: 0.3, r1: 0.8, color, t: 0, life: 0.4 });
  emit('upgradeDone');
  emit('changed');
}
