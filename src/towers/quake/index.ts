import { QUAKE_FUSE } from '../../config/tuning';
import { S } from '../../core/state';
import { hurt } from '../../enemies/damage';
import { collapseTunnelsNear } from '../../enemies/digger/tunnels';
import { expendTower } from '../placement';
import type { TowerDef } from '../types';
import { hypot } from '../../core/dmath';

/**
 * Quake: a bomb, not a tower. Dropped from the tray, it ticks for `QUAKE_FUSE` s, then blasts once and is gone
 * (nothing comes back). The blast wears down finished tunnels in range (1 / their strength), knocks back a dig
 * in progress and crushes diggers. Diggers build each tunnel stronger than the last, so later ones take more quakes.
 */
export const quake: TowerDef = {
  type: 'quake',
  name: 'Quake',
  desc: 'a bomb: caves in tunnels, then it is gone',
  cost: 3,
  shape: 'octa',
  color: '#8a6a45',
  range: 2.4,
  rate: 1,
  damage: 6,
  turret: false,
  threat: 0, // gone in a moment: diggers don't plan around it
  act(t, stats, dt) {
    t.fuse ??= QUAKE_FUSE;
    const before = t.fuse;
    t.fuse -= dt;
    if (Math.floor(before * 3) !== Math.floor(t.fuse * 3)) t.kick = 0.6; // ticks while the fuse burns
    if (t.fuse > 0) return;
    collapseTunnelsNear(t.x, t.y, stats.range);
    for (const e of S.enemies)
      if (e.type === 'digger' && e.hp > 0 && hypot(e.x - t.x, e.y - t.y) < stats.range) hurt(e, stats.damage);
    t.cooldown = t.cooldownMax = 1; // counts as having fired (blast sound)
    S.effects.push({ kind: 'ring', x: t.x, y: t.y, r0: 0.3, r1: stats.range, color: this.color, t: 0, life: 0.6 });
    expendTower(t);
  },
};
