import type { Tower, TowerBranch, TowerType } from '../core/types';

export type TowerShape = 'circle' | 'square' | 'tri' | 'diamond' | 'octa' | 'hex' | 'gate';

export interface TowerStats {
  range: number;
  rate: number; // shots per second
  damage: number;
  area: number; // burst radius (0 if none)
  slow: number; // seconds of slow applied (0 if none)
}

/** Everything that makes one tower type: numbers, looks, and what it does each frame. */
export interface TowerDef {
  type: TowerType;
  name: string;
  desc: string;
  cost: number;
  shape: TowerShape;
  color: string;
  range: number;
  rate: number;
  damage: number;
  area?: number;
  slow?: number;
  /** Has a barrel that turns towards its target (false: pulses in place). */
  turret: boolean;
  /** Upgrade button text that differs from the usual (BRANCH_TEXT), e.g. a healer's Power heals more. */
  upgradeText?: Partial<Record<TowerBranch, string>>;
  /** How much diggers avoid its coverage (1 = a killing tower). */
  threat: number;
  /** Called when the tower is ready to act (not upgrading, not jammed). */
  act(t: Tower, stats: TowerStats, dt: number): void;
}
