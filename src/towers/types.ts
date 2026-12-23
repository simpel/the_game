import type { Tower, TowerBranch, TowerType } from '../core/types';

export type TowerShape = 'circle' | 'tri' | 'diamond' | 'octa' | 'hex' | 'gate';

export interface TowerStats {
  range: number;
  rate: number; // shots per second
  damage: number;
  slow: number; // seconds of slow applied (0 if none)
}

/** Everything that makes one tower type: numbers, looks, and what it does each frame. */
export interface TowerDef {
  type: TowerType;
  name: string;
  desc: string;
  cost: number;
  /** Coins to unlock it, once per run, before it can be built (towers/unlocks.ts); none: open from the start. */
  unlock?: number;
  shape: TowerShape;
  color: string;
  range: number;
  rate: number;
  damage: number;
  slow?: number;
  /** Has a barrel that turns towards its target (false: pulses in place). */
  turret: boolean;
  /** Damage is its job: its coins and damage count in `S.worth`, what the missiles are measured against. */
  shoots?: boolean;
  /** Upgrade button text that differs from the usual (BRANCH_TEXT), e.g. a healer's Power heals more. */
  upgradeText?: Partial<Record<TowerBranch, string>>;
  /** How much diggers avoid its coverage (1 = a killing tower). */
  threat: number;
  /** Called when the tower is ready to act (not upgrading, not jammed). */
  act(t: Tower, stats: TowerStats, dt: number): void;
}
