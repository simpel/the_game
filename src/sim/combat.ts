import { PALETTE } from '../config/palette';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Enemy } from '../core/types';
import { hurt } from '../enemies/damage';
import { TOWERS } from '../towers/index';
import { depotStats, towerStats } from '../towers/stats';
import { tickUpgrade } from '../towers/upgrades';
import { gunTop } from '../world/house';
import { ring, spark } from './effects';
import { atan2, cos, hypot, sin } from '../core/dmath';

/** The depot's slow field and guard gun. */
function tickDepot(dt: number): void {
  const d = S.depot;
  const st = depotStats();
  d.cooldown = Math.max(0, d.cooldown - dt);
  d.kick = Math.max(0, d.kick - dt * 7);
  if (d.upgrades.field)
    for (const e of S.enemies) if (e.hp > 0 && hypot(e.x, e.y) < st.fieldRange) e.slow = Math.max(e.slow, 0.15);
  if (d.upgrades.guard && d.cooldown <= 0) {
    let target: Enemy | null = null;
    for (const e of S.enemies)
      if (e.hp > 0 && hypot(e.x, e.y) < st.guardRange && (!target || e.remaining < target.remaining)) target = e;
    if (target) {
      d.cooldown = 1 / st.guardRate;
      emit('fire', 'guard');
      const gun = gunTop(d.upgrades.guard); // from the plan, not the drawing: a replay fires from the same spot
      const a = atan2(target.y - gun.y, target.x - gun.x);
      d.angle = a;
      d.kick = 1;
      S.bullets.push({
        x: gun.x + cos(a) * st.guardBarrel, y: gun.y + sin(a) * st.guardBarrel, px: 0, py: 0, speed: 16, color: PALETTE.ink, done: false,
        target, damage: st.guardDamage,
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

function tickShells(dt: number): void {
  for (const s of S.shells) {
    s.t += dt;
    if (s.t < s.duration || s.done) continue;
    s.done = true;
    for (const e of S.enemies) if (e.hp > 0 && hypot(e.x - s.x1, e.y - s.y1) < s.area) hurt(e, s.damage);
    ring(s.x1, s.y1, 0.15, s.area, s.color, 0.35);
    emit('impact');
  }
  S.shells = S.shells.filter((s) => !s.done);
}

function tickBullets(dt: number): void {
  for (const b of S.bullets) {
    const tx = b.target.x;
    const ty = b.target.y;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = hypot(dx, dy);
    const step = b.speed * dt;
    b.px = b.x;
    b.py = b.y;
    if (d > step && d >= 0.12) {
      b.x += (dx / d) * step;
      b.y += (dy / d) * step;
      continue;
    }
    b.done = true;
    if ('jam' in b) {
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
    } else if (b.target.hp > 0) {
      hurt(b.target, b.damage);
      spark(tx, ty, b.color);
    }
  }
  S.bullets = S.bullets.filter((b) => !b.done);
}

export function tickCombat(dt: number): void {
  tickDepot(dt);
  tickTowers(dt);
  tickShells(dt);
  tickBullets(dt);
  for (const t of S.towers) t.kick = Math.max(0, t.kick - dt * 7);
}
