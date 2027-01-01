import { S } from '../../core/state';
import type { Enemy } from '../../core/types';
import { hurt } from '../../enemies/damage';
import { spark } from '../../sim/effects';
import { frontmostInRange } from '../targeting';
import type { TowerDef } from '../types';
import { hypot } from '../../core/dmath';

/** How many more enemies a bolt jumps to, how far each jump reaches (cells), and the share of its damage it keeps per jump. */
const JUMPS = 3;
const JUMP_REACH = 1.5;
const JUMP_KEEPS = 0.7;

/** The live enemy nearest to `from`, within a jump and not struck by this bolt yet. */
function next(from: Enemy, struck: Enemy[]): Enemy | null {
  let best: Enemy | null = null;
  let near = JUMP_REACH;
  for (const e of S.enemies) {
    if (e.hp <= 0 || struck.includes(e)) continue;
    const d = hypot(e.x - from.x, e.y - from.y);
    if (d < near) {
      near = d;
      best = e;
    }
  }
  return best;
}

/**
 * Tesla: a bolt strikes the frontmost enemy in range at once, then jumps from enemy to enemy, weaker each time. So it
 * shines where they drive close together; a lone one takes a single hit. Jumps may leave the tower's own range.
 */
export const tesla: TowerDef = {
  type: 'tesla',
  name: 'Tesla',
  desc: 'lightning that jumps between enemies',
  shape: 'hex',
  color: '#c9579b',
  turret: false,
  shoots: true,
  threat: 0.9,
  act(t, stats) {
    if (t.cooldown > 0) return;
    const first = frontmostInRange(t, stats.range);
    if (!first) return;
    t.cooldown = t.cooldownMax = 1 / stats.rate;
    t.kick = 1;
    // the whole chain is picked before anyone is hurt, each jump from where the last one struck
    const struck: Enemy[] = [];
    for (let e: Enemy | null = first; e && struck.length <= JUMPS; e = next(e, struck)) struck.push(e);
    let damage = stats.damage;
    let from: { x: number; y: number } = t;
    struck.forEach((e, i) => {
      hurt(e, damage, 'towers');
      S.effects.push({ kind: 'bolt', x1: from.x, y1: from.y, x2: e.x, y2: e.y, color: this.color, width: 0.13 - 0.015 * i, t: -0.04 * i, life: 0.36 });
      spark(e.x, e.y, this.color);
      damage *= JUMP_KEEPS;
      from = e;
    });
  },
};
