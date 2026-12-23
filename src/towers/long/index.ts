import { S } from '../../core/state';
import { hurt } from '../../enemies/damage';
import { spark } from '../../sim/effects';
import { aimAndFire } from '../targeting';
import type { TowerDef } from '../types';

/** Long: far reach, slow, hits instantly with a beam. */
export const long: TowerDef = {
  type: 'long',
  name: 'Long',
  desc: 'far reach, slow fire',
  cost: 4,
  unlock: 5,
  shape: 'diamond',
  color: '#7a63a8',
  range: 5,
  rate: 0.35,
  damage: 5,
  turret: true,
  shoots: true,
  threat: 1,
  act(t, stats, dt) {
    aimAndFire(t, stats, dt, (target) => {
      hurt(target, stats.damage, 'towers');
      S.effects.push({ kind: 'line', x1: t.x, y1: t.y, x2: target.x, y2: target.y, color: this.color, width: 0.08, t: 0, life: 0.22 });
      spark(target.x, target.y, this.color);
    });
  },
};
