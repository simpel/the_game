import { disc } from '../shapes';
import type { EnemyDef } from '../types';

/** What a splitter breaks into. Never spawns on its own. */
export const mini: EnemyDef = {
  type: 'mini', color: '#3f8f86', hp: 0.3, speed: 1.6, gap: 0, damage: 1, size: 0.6,
  shape: disc(0.13),
};
