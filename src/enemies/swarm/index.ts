import { S } from '../../core/state';
import { disc } from '../shapes';
import type { EnemyDef } from '../types';

/** Small and weak, but they come four at a time. */
export const swarm: EnemyDef = {
  type: 'swarm', color: '#b49a4c', gap: 0.2, size: 0.7,
  name: 'swarms',
  intro: { tier: 2, weight: 1 },
  shape: disc(0.13),
  followers: 3,
  onSpawn() {
    for (let i = 0; i < 3; i++) S.queue.push('swarm');
  },
};
