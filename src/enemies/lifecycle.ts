import { emit } from "../core/events";
import { enemyNum } from "../core/numbers";
import { S } from "../core/state";
import type { Enemy } from "../core/types";
import { shards } from "../sim/effects";
import {
  DEPOT_RADIUS,
  HIT_SCALE,
  WALL_GAP,
} from "../config/balance";
import { poundGate } from "../towers/gate";
import { ENEMIES } from "./index";
import { advance, placeOnPath } from "./movement";

/** Moves every enemy; ones reaching the depot cost lives. */
export function tickEnemies(dt: number): void {
  for (const e of S.enemies) {
    const def = ENEMIES[e.type];
    e.slow -= dt;
    e.age += dt;
    e.flash = Math.max(0, e.flash - dt * 6);
    def.beforeMove?.(e, dt);
    e.digging = false;
    e.atGate = null;
    const inOwnTunnel = !!e.tunnel && !e.tunnel.done; // diggers scurry up their own tunnel to the front
    advance(e, e.speed * (e.slow > 0 ? 0.5 : 1) * (inOwnTunnel ? 2 : 1) * dt);
    placeOnPath(e, dt);
    def.afterMove?.(e, dt);
    if (e.hp > 0 && e.atGate)
      poundGate(e, e.atGate, dt); // a digger pounds the gate down, standing in the open
    else e.pound = 0;
    // a standing wall stops them short of the house, against its outer face
    if (
      e.hp > 0 &&
      e.remaining <= (S.wall > 0 ? DEPOT_RADIUS + WALL_GAP + 0.35 : 1e-6)
    )
      reachDepot(e);
  }
}

/** Share of lives lost: 0 at full lives, 1 at none. */
const danger = (): number =>
  Math.min(1, Math.max(0, 1 - S.lives / S.maxLives));

/** Once the shield is dented the base pulses an alarm, faster as it drops. */
export function tickAlarm(dt: number): void {
  const d = danger();
  if (S.phase !== "play" || d <= 0) {
    S.alarmTimer = 0;
    return;
  }
  S.alarmTimer -= dt;
  if (S.alarmTimer > 0) return;
  S.alarmTimer = 1.8 - 1.5 * d; // a slow pulse after the first hit, ~0.3 s on the last life
  emit("alarm", d);
}

function reachDepot(e: Enemy): void {
  // what is left of the enemy hits: one shot nearly dead barely dents the house, a fresh one hits in full
  const share = e.maxHp > 0 ? Math.min(1, Math.max(0, e.hp / e.maxHp)) : 1;
  e.hp = 0;
  e.gone = true;
  if (S.phase !== "play") return;
  const purse = S.purses.find((q) => q.wave === e.wave);
  if (purse) purse.leaked = true;
  const dmg = enemyNum(e.type, "damage") * HIT_SCALE * S.tune.hit * share; // × the live tuning's hit knob
  const walled = S.wall > 0;
  const wallLost = share; // one step per hit, whatever hit it, × what is left of it
  if (walled) {
    // the wall takes the whole hit and sinks; the house behind it takes nothing and doesn't shake
    S.wall = Math.max(0, S.wall - wallLost);
    shards(e.x, e.y, ENEMIES[e.type].color, 4, ENEMIES[e.type].size);
  } else {
    S.lives -= dmg;
    S.depotHit = 1;
  }
  // the house's health is its wall while one stands, its lives once it is down
  emit("hurt", 0, 0, DEPOT_RADIUS, walled ? wallLost : dmg, S.depot);
  emit("depotHit", danger());
  emit("changed");
  if (S.lives <= 0) {
    // the run ends here, inside the step, so a replay ends at the same step
    S.phase = "over";
    S.stats.secs = Math.round(S.time);
    emit("gameOver");
  }
}

/** Death effects and rewards for enemies killed this frame; then drops all dead enemies. */
export function clearDead(): void {
  for (const e of S.enemies) {
    if (e.hp > 0 || e.gone || e.popped) continue;
    e.popped = true;
    const def = ENEMIES[e.type];
    S.effects.push({
      kind: "pop",
      x: e.x,
      y: e.y,
      color: def.color,
      t: 0,
      life: 0.35,
    });
    shards(e.x, e.y, def.color, 6, def.size);
    def.onDeath?.(e);
    S.stats.kills++;
    emit("kill", e.type);
    emit("changed"); // enemies left
  }
  S.enemies = S.enemies.filter((e) => e.hp > 0);
}
