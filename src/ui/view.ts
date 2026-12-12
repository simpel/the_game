// What the player is doing right now (not game state: never saved, never simulated).
import type { Point, Tower, Upgradable } from '../core/types';

/** An empty build spot whose build menu is open; `gate`: a free dug tunnel cell, where only a gate can go. */
export interface Spot extends Point {
  gate: boolean;
}

export const view = {
  /** Tower (or depot) whose upgrade popover is open. */
  pick: null as Upgradable | null,
  /** Empty spot whose build menu is open (never at the same time as `pick`). */
  spot: null as Spot | null,
  /** Zoomed in to build (vs. the overview of the whole map). */
  edit: false,
  /** A just-placed tower shows its range for a moment. */
  focus: null as { tower: Tower; until: number } | null,
  /** A hint shown for a moment, in place of the usual one. */
  flash: null as string | null,
};
