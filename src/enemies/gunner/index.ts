import { BUILD_REACH, GUNNER_HIT } from '../../config/balance';
import { towerNum } from '../../core/numbers';
import { S } from '../../core/state';
import type { Tower } from '../../core/types';
import { disc } from '../shapes';
import type { EnemyDef } from '../types';
import { atan2, hypot } from '../../core/dmath';
import { flying, heliAir } from '../../sim/heli';

/** Its reach over an un-upgraded Dot's, so it opens fire first, whatever this week's numbers say. */
const OUTRANGE = 1.25;
/** At least this far past the farthest build spot from the road, so no tower there is out of its reach. The margin
 * covers the corners the road cuts (up to 0.35 cells) and leaves it time to fire as it drives by. */
const PAST_SPOTS = 0.5;
const reach = (): number => Math.max(towerNum('gun', 'range') * OUTRANGE, BUILD_REACH + PAST_SPOTS);
const SHOT = { every: 2.2, jam: 0.8 };

/** Shoots back: the nearest working tower (or the helicopter overhead) loses health (a tower jams a moment); at 0 it breaks. */
export const gunner: EnemyDef = {
  type: 'gunner', color: '#c0603a', gap: 1, size: 1,
  name: 'gunners — they shoot your towers',
  intro: { tier: 6, weight: 1 },
  shape: disc(0.15),
  beforeMove(e, dt) {
    if (e.hp <= 0 || S.phase !== 'play') return;
    e.shootCooldown = (e.shootCooldown ?? SHOT.every * 0.5) - dt;
    let target: Tower | null = null;
    let best = reach();
    for (const t of S.towers) {
      if (t.hp <= 0) continue; // already down
      const d = hypot(t.x - e.x, t.y - e.y);
      if (d < best) {
        best = d;
        target = t;
      }
    }
    // a helicopter overhead is fair game too (measured to the ground under it), nearest first
    const h = S.heli;
    const air = flying(h) && hypot(h!.x - e.x, h!.y - e.y) < best;
    const aimAt = air ? heliAir(h!) : target;
    e.aim = aimAt ? atan2(aimAt.y - e.y, aimAt.x - e.x) : e.angle;
    if (aimAt && e.shootCooldown <= 0) {
      e.shootCooldown = SHOT.every;
      const shot = { x: e.x, y: e.y, px: e.x, py: e.y, speed: 7, color: this.color, done: false, damage: GUNNER_HIT };
      S.bullets.push(air ? { ...shot, target: h!, heli: true as const } : { ...shot, target: target!, jam: SHOT.jam });
    }
  },
  drawOver(ctx, e) {
    if (e.hp <= 0) return;
    const a = e.aim ?? e.angle;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x + Math.cos(a) * 0.27, e.y + Math.sin(a) * 0.27);
    ctx.stroke();
  },
};
