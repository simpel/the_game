import type { Branch, DepotBranch, TowerBranch } from '../core/types';

export const TOWER_BRANCHES: TowerBranch[] = ['reach', 'power', 'speed'];
export const DEPOT_BRANCHES: DepotBranch[] = ['walls', 'guard', 'field'];
export const BRANCH_MAX = 3;
export const UPGRADE_COST = 1;

/** Upgrades take time; a tower holds fire meanwhile. */
export const upgradeTime = (level: number): number => 2 + level * 0.6;

/** Button text: [name, what the next level gives (first level, later levels)]. */
export const BRANCH_TEXT: Record<Branch, { name: string; next: string | [first: string, later: string] }> = {
  reach: { name: 'Reach', next: '+16% range' },
  power: { name: 'Power', next: '+55% dmg' },
  speed: { name: 'Velocity', next: '+30% rate' },
  walls: { name: 'Walls', next: '+4 lives' },
  guard: { name: 'Gun', next: ['+gun', '+gun power'] },
  field: { name: 'Slow', next: ['slow zone', '+zone size'] },
};
