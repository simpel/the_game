import { GATE_HP_UP, WALL_PER_LEVEL } from '../config/tuning';
import type { Branch, DepotBranch, TowerBranch } from '../core/types';

export const TOWER_BRANCHES: TowerBranch[] = ['reach', 'power', 'speed'];
/** A gate grows stronger (more health) or gets guns that shoot along its tunnel. */
export const GATE_BRANCHES: TowerBranch[] = ['armor', 'guns'];
export const DEPOT_BRANCHES: DepotBranch[] = ['walls', 'guard', 'field'];
export const BRANCH_MAX = 3;

/** Upgrades take time; a tower holds fire meanwhile. */
export const upgradeTime = (level: number): number => 2 + level * 0.6;

/** Button text: [name, what the next level gives (first level, later levels)]. */
export const BRANCH_TEXT: Record<Branch, { name: string; next: string | [first: string, later: string] }> = {
  reach: { name: 'Reach', next: '+16% range' },
  power: { name: 'Power', next: '+55% dmg' },
  speed: { name: 'Velocity', next: '+30% rate' },
  armor: { name: 'Armor', next: `+${GATE_HP_UP} health` },
  guns: { name: 'Guns', next: ['+guns', '+gun power'] },
  walls: { name: 'Walls', next: `+${WALL_PER_LEVEL} wall` },
  guard: { name: 'Gun', next: ['+gun', '+gun power'] },
  field: { name: 'Slow', next: ['slow zone', '+zone size'] },
};
