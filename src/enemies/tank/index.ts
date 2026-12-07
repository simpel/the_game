import { roundedBody } from '../shapes';
import type { EnemyDef } from '../types';

export const tank: EnemyDef = {
  type: 'tank', color: '#2e3440', hp: 4, speed: 0.8, gap: 1.2, damage: 3, size: 1.35,
  name: 'tanks',
  intro: { tier: 4, weight: 0.6 },
  shape: roundedBody(0.4, 0.26, 0.08),
};
