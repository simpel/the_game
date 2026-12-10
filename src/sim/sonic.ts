// The sonic bomb, bought from the house menu: one shockwave rolls out from the house across the whole map and
// wipes every enemy (and gunner shot) it passes. Enemies still to come keep coming.
import { credit } from "./purse";
import { SONIC_COST, SONIC_TIME } from "../config/balance";
import { emit } from "../core/events";
import { S } from "../core/state";
import { hypot, ipow } from "../core/dmath";

export const canSonic = (): boolean =>
  S.phase === "play" && !S.shock && S.coins >= SONIC_COST;

/** Sets off the bomb; the wave leaves the house `lead` s (game time) later, so the view can zoom out first. */
export function sonicBlast(lead = 0): boolean {
  if (!canSonic()) return false;
  S.coins -= SONIC_COST;
  // far enough to pass everything: the road's end, every enemy, every tunnel
  let reach = 0;
  const far = (p: { x: number; y: number }) =>
    (reach = Math.max(reach, hypot(p.x, p.y)));
  S.road.forEach(far);
  S.enemies.forEach(far);
  for (const t of S.tunnels) t.cells.forEach(far);
  S.shock = { t: -lead, reach: reach + 3 };
  if (lead <= 0) emit("sonic");
  emit("changed");
  return true;
}

/** How far out the front is: fast at first, easing out at the map's edge. */
export const shockRadius = (w: { t: number; reach: number }): number =>
  w.t <= 0 ? 0 : w.reach * (1 - ipow(1 - Math.min(1, w.t / SONIC_TIME), 2));

export function tickShock(dt: number): void {
  const w = S.shock;
  if (!w) return;
  const before = w.t;
  w.t += dt;
  if (before < 0 && w.t >= 0) emit("sonic"); // the boom, as the wave leaves the house
  const r = shockRadius(w);
  for (const e of S.enemies)
    if (e.hp > 0 && hypot(e.x, e.y) <= r) {
      credit(e, e.hp); // a bought blast pays like any other damage
      e.hp = 0;
    }
  S.bullets = S.bullets.filter((b) => hypot(b.x, b.y) > r);
  if (w.t >= SONIC_TIME + 0.5) S.shock = null; // the band fades out past the edge
}
