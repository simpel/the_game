import { disc } from '../shapes';
import type { EnemyDef } from '../types';

/** What a splitter breaks into. Never spawns on its own. */
export const mini: EnemyDef = {
  type: 'mini', color: '#3f8f86', gap: 0, size: 0.6,
  shape: disc(0.13),
};
