import { DIG_ARMOR, DIG_MIN_ROAD, SHORTCUT_EXIT, SHORTCUT_SHARE } from '../../config/tuning';
import { S, roadLength } from '../../core/state';
import type { EnemyDef } from '../types';
import { digAt, planDig } from './tunnels';

/** Tunnels around your towers: some toward the house, some a shortcut between two stretches of road. See tunnels.ts. */
export const digger: EnemyDef = {
  type: 'digger', color: '#9a7b55', hp: 1.3, speed: 0.95, gap: 1.1, damage: 1, size: 1.05,
  name: 'diggers — tunnel shortcuts',
  intro: { tier: 3, weight: 0.7 },
  available: () => roadLength() >= DIG_MIN_ROAD,
  shape(ctx) {
    ctx.beginPath();
    ctx.moveTo(0.26, 0);
    ctx.lineTo(0.06, -0.15);
    ctx.lineTo(-0.18, -0.15);
    ctx.quadraticCurveTo(-0.24, -0.15, -0.24, -0.09);
    ctx.lineTo(-0.24, 0.09);
    ctx.quadraticCurveTo(-0.24, 0.15, -0.18, 0.15);
    ctx.lineTo(0.06, 0.15);
    ctx.closePath();
  },
  decorate(ctx, e) {
    // drill stripes, spinning fast while digging
    ctx.strokeStyle = '#fbfaf7';
    ctx.lineWidth = 0.03;
    const o = (e.age * (e.digging ? 3 : 0.8)) % 0.1;
    for (let x = -0.02 + o; x < 0.2; x += 0.1) {
      ctx.beginPath();
      ctx.moveTo(x, -0.1 + x * 0.4);
      ctx.lineTo(x, 0.1 - x * 0.4);
      ctx.stroke();
    }
  },
  takeDamage: (e, damage) => (e.digging ? damage * DIG_ARMOR : damage), // dug in: harder to hit
  beforeMove(e) {
    // no dig going on: this digger plans one from where it is
    if (!S.activeDig && !e.tunnel && S.time >= S.digRetryAt) {
      // rubble they can still reach comes first: rebuilding is cheaper than a fresh dig
      // some dig for the house, some cut a smart shortcut between two stretches of road (falling back to the house)
      const shortcut = S.rng.waves() < SHORTCUT_SHARE;
      S.activeDig =
        S.tunnels.find((t) => t.rubble && t.entry <= e.dist) ??
        (shortcut ? planDig(e.dist, SHORTCUT_EXIT) : null) ??
        planDig(e.dist);
      if (!S.activeDig) S.digRetryAt = S.time + 0.5;
    }
  },
  afterMove: digAt,
};
