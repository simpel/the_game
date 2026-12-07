import { roundedBody } from '../shapes';
import type { EnemyDef } from '../types';

export const fast: EnemyDef = {
  type: 'fast', color: '#d4728f', hp: 0.6, speed: 2.1, gap: 0.45, damage: 1, size: 1,
  name: 'fast cars',
  intro: { tier: 1, weight: 2 },
  shape: roundedBody(0.5, 0.18, 0.09),
};
