import { S } from '../../core/state';
import { aimAndFire } from '../targeting';
import type { TowerDef } from '../types';

/** Burst: lobs a shell that hurts a whole cluster where it lands. */
export const burst: TowerDef = {
  type: 'burst',
  name: 'Burst',
  desc: 'hits a cluster',
  cost: 3,
  shape: 'square',
  color: '#eea43a',
  range: 2.2,
  rate: 0.55,
  damage: 1.4,
  area: 1.1,
  turret: true,
  threat: 1,
  act(t, stats, dt) {
    aimAndFire(t, stats, dt, (target) => {
      S.shells.push({
        x0: t.x, y0: t.y, x1: target.x, y1: target.y, t: 0, duration: 0.35,
        damage: stats.damage, area: stats.area, color: this.color, done: false,
      });
    });
  },
};
