import { roundedBody } from '../shapes';
import type { EnemyDef } from '../types';

/** The basic car. Always in the mix. */
export const grunt: EnemyDef = {
  type: 'grunt', color: '#62666f', hp: 1, speed: 1.25, gap: 0.8, damage: 1, size: 1,
  intro: { tier: 0, weight: 4 },
  shape: roundedBody(0.4, 0.26, 0.08),
};
