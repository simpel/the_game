import { S } from '../../core/state';
import { aimAndFire } from '../targeting';
import type { TowerDef } from '../types';
import { cos, sin } from '../../core/dmath';

/** Dot: quick single shots. */
export const gun: TowerDef = {
  type: 'gun',
  name: 'Dot',
  desc: 'quick, single target',
  cost: 2,
  shape: 'circle',
  color: '#e05a47',
  range: 2.6,
  rate: 1.6,
  damage: 1,
  turret: true,
  shoots: true,
  threat: 1,
  act(t, stats, dt) {
    aimAndFire(t, stats, dt, (target) => {
      S.bullets.push({
        x: t.x + cos(t.angle) * 0.35, y: t.y + sin(t.angle) * 0.35, px: t.x, py: t.y,
        speed: 16, color: this.color, done: false, target, damage: stats.damage, from: 'towers',
      });
    });
  },
};
