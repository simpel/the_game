import { roundedBody } from '../shapes';
import type { EnemyDef } from '../types';

/** Flat damage reduction: small hits barely scratch it. */
export const armor: EnemyDef = {
  type: 'armor', color: '#56707f', gap: 1, size: 1.1,
  name: 'armored — shrug off small hits',
  intro: { tier: 3, weight: 1 },
  shape: roundedBody(0.42, 0.3, 0.04),
};
