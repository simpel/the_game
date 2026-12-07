import { roundedBody } from '../shapes';
import type { EnemyDef } from '../types';

/** Flat damage reduction: small hits barely scratch it. */
export const armor: EnemyDef = {
  type: 'armor', color: '#56707f', hp: 1.5, speed: 1, gap: 1, damage: 2, size: 1.1, armor: 1,
  name: 'armored — shrug off small hits',
  intro: { tier: 3, weight: 1 },
  shape: roundedBody(0.42, 0.3, 0.04),
};
