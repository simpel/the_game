// What the player is doing right now (not game state: never saved, never simulated).
import type { Point, Tower, TowerType, Upgradable } from '../core/types';

export interface Drag {
  pointerId: number;
  type: TowerType;
  /** Set when moving a placed tower; unset when dragging a new one from the tray. */
  from?: Tower;
  startX: number;
  startY: number;
  moving: boolean;
  /** Snapped build spot under the ghost, if any. */
  cell: Point | null;
  world: Point;
  button?: HTMLElement;
}

export const view = {
  /** Tower (or depot) whose upgrade popover is open. */
  pick: null as Upgradable | null,
  drag: null as Drag | null,
  /** Zoomed in to build (vs. the overview of the whole map). */
  edit: false,
  mode: 'build' as 'build' | 'delete',
  /** A just-placed tower shows its range for a moment. */
  focus: null as { tower: Tower; until: number } | null,
  /** Kill-goal ring progress as drawn (eases towards the real value). */
  shownGoal: 0,
};

export const draggingOnMap = (): boolean => !!view.drag?.moving;
