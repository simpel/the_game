import { roundedBody } from '../shapes';
import type { EnemyDef } from '../types';

/** The basic car. Always in the mix. */
export const grunt: EnemyDef = {
  type: 'grunt', color: '#62666f', gap: 0.8, size: 1,
  intro: { tier: 0, weight: 4 },
  shape: roundedBody(0.4, 0.26, 0.08),
};
