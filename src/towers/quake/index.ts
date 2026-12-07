import { S } from '../../core/state';
import { hurt } from '../../enemies/damage';
import { collapseTunnelsNear } from '../../enemies/digger/tunnels';
import type { TowerDef } from '../types';

/**
 * Quake: the anti-digger tower. It ignores the road; each pulse caves in dug tunnel cells within range
 * (a finished tunnel collapses completely, an active dig loses its progress back to the quake) and
 * shakes diggers in range hard.
 */
export const quake: TowerDef = {
  type: 'quake',
  name: 'Quake',
  desc: 'caves in tunnels, crushes diggers',
  cost: 3,
  shape: 'octa',
  color: '#8a6a45',
  range: 2.4,
  rate: 0.35,
  damage: 3,
  turret: false,
  threat: 1.5, // diggers steer well clear of it
  act(t, stats) {
    if (t.cooldown > 0) return;
    const caved = collapseTunnelsNear(t.x, t.y, stats.range);
    let hit = false;
    for (const e of S.enemies)
      if (e.type === 'digger' && e.hp > 0 && Math.hypot(e.x - t.x, e.y - t.y) < stats.range) {
        hurt(e, stats.damage);
        hit = true;
      }
    if (!caved && !hit) return;
    t.cooldown = t.cooldownMax = 1 / stats.rate;
    t.kick = 1;
    S.effects.push({ kind: 'ring', x: t.x, y: t.y, r0: 0.3, r1: stats.range, color: this.color, t: 0, life: 0.6 });
  },
};
