import { PALETTE } from '../config/palette';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Enemy } from '../core/types';
import { hurt } from '../enemies/damage';
import { TOWERS } from '../towers/index';
import { depotStats, towerStats } from '../towers/stats';
import { tickUpgrade } from '../towers/upgrades';
import { gunTop } from '../world/house';
import { ring, shards, spark } from './effects';
import { heliAir, hitHeli, tickHeli } from './heli';
import { atan2, cos, hypot, sin } from '../core/dmath';

/** The missile launcher's pick: the toughest enemy in reach (a boss before a crowd), then the one closest to the house. */
function toughestInReach(range: number): Enemy | null {
  let best: Enemy | null = null;
  for (const e of S.enemies)
    if (e.hp > 0 && hypot(e.x, e.y) < range && (!best || e.hp > best.hp || (e.hp === best.hp && e.remaining < best.remaining)))
      best = e;
  return best;
}

/**
 * The missile launcher's turn rate (rad/s). Its missiles go straight for the target: they leave slowly
 * (MISSILE_START cells/s) while the thrust warms up over MISSILE_WARM s, then rush in, gaining up to
 * MISSILE_ACCEL cells/s every second, to MISSILE_TOP.
 */
const LAUNCHER_TURN = 3.2;
const MISSILE_START = 1;
const MISSILE_WARM = 0.4;
const MISSILE_ACCEL = 50;
const MISSILE_TOP = 24;

/** The depot's slow field and missile launcher. */
function tickDepot(dt: number): void {
  const d = S.depot;
  const st = depotStats();
  d.cooldown = Math.max(0, d.cooldown - dt);
  d.kick = Math.max(0, d.kick - dt * 7);
  if (d.upgrades.field)
    for (const e of S.enemies) if (e.hp > 0 && hypot(e.x, e.y) < st.fieldRange) e.slow = Math.max(e.slow, 0.15);
  const target = d.upgrades.guard ? toughestInReach(st.guardRange) : null;
  if (target) {
    // the launcher turns toward its target at a steady pace and fires once it points there
    const gun = gunTop(d.upgrades.guard); // from the plan, not the drawing: a replay fires from the same spot
    const want = atan2(target.y - gun.y, target.x - gun.x);
    const diff = ((want - d.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const turn = LAUNCHER_TURN * dt;
    d.angle += Math.max(-turn, Math.min(turn, diff));
    if (d.cooldown <= 0 && Math.abs(diff) < 0.12) {
      d.cooldown = 1 / st.guardRate;
      emit('fire', 'guard');
      const a = d.angle;
      d.kick = 1;
      const far = hypot(target.x - gun.x, target.y - gun.y);
      const x = gun.x + cos(a) * st.guardBarrel;
      const y = gun.y + sin(a) * st.guardBarrel;
      // leaves slowly, warms up, then rushes straight in, faster and faster
      S.bullets.push({
        x, y, px: x, py: y, speed: MISSILE_START, accel: MISSILE_ACCEL, warm: MISSILE_WARM,
        color: PALETTE.danger, done: false, target, damage: st.guardDamage, from: 'missiles', splash: st.guardSplash, arc: { peak: 0, flown: 0 },
      });
    }
  }
  tickUpgrade(d, dt);
}

function tickTowers(dt: number): void {
  for (const t of S.towers) {
    t.cooldown = Math.max(0, t.cooldown - dt);
    if (t.job) {
      tickUpgrade(t, dt);
      continue;
    }
    if (t.hp <= 0) continue; // shot down (a gate: its wall torn down, gun and all): broken until repaired
    if (t.jam > 0) {
      t.jam -= dt; // hit by a gunner: jammed for a moment
      continue;
    }
    const before = t.cooldown;
    TOWERS[t.type].act(t, towerStats(t), dt);
    if (t.cooldown > before) emit('fire', t.type); // every tower resets its cooldown when it fires
  }
}

function tickBullets(dt: number): void {
  for (const b of S.bullets) {
    const aim = 'heli' in b ? heliAir(b.target) : b.target; // a helicopter is hit up in the air
    const tx = aim.x;
    const ty = aim.y;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = hypot(dx, dy);
    if ('accel' in b && b.accel) {
      // a missile: its thrust grows as it warms up (square of the warm-up, so it lingers, then goes), then full
      const w = b.warm! > 0 ? (b.warm = Math.max(0, b.warm! - dt)) : 0;
      const k = 1 - w / MISSILE_WARM;
      b.speed = Math.min(MISSILE_TOP, b.speed + b.accel * k * k * dt);
    }
    const step = b.speed * dt;
    b.px = b.x;
    b.py = b.y;
    if (d > step && d >= 0.12) {
      b.x += (dx / d) * step;
      b.y += (dy / d) * step;
      if ('arc' in b && b.arc) b.arc.flown += step;
      continue;
    }
    b.done = true;
    if ('heli' in b) {
      if (S.heli === b.target) hitHeli(b.target, b.damage);
    } else if ('jam' in b) {
      const t = b.target;
      if (S.towers.includes(t) && t.hp > 0) {
        t.jam = Math.max(t.jam, b.jam);
        const lost = Math.min(t.hp, b.damage);
        t.hp -= lost;
        emit('jammed');
        emit('hurt', t.x, t.y, 0.4, lost, t);
        spark(tx, ty, b.color);
        if (t.hp <= 0) {
          emit('towerBroken');
          emit('banner', 'Tower down', 'repair it from its menu');
        }
        emit('changed');
      }
    } else if ('splash' in b && b.splash) {
      // a missile: lands where its target is (or was), and hurts everything round it
      for (const e of S.enemies) {
        if (e.hp <= 0) continue;
        if (e === b.target) hurt(e, b.damage, b.from);
        else if (hypot(e.x - tx, e.y - ty) < b.splash) hurt(e, b.damage * 0.5, b.from);
      }
      ring(tx, ty, 0.15, b.splash, b.color, 0.35);
      shards(tx, ty, b.color, 5, 1);
      emit('boom');
    } else if (b.target.hp > 0) {
      hurt(b.target, b.damage, b.from);
      spark(tx, ty, b.color);
    }
  }
  S.bullets = S.bullets.filter((b) => !b.done);
}

export function tickCombat(dt: number): void {
  tickDepot(dt);
  tickTowers(dt);
  tickHeli(dt);
  tickBullets(dt);
  for (const t of S.towers) t.kick = Math.max(0, t.kick - dt * 7);
}
