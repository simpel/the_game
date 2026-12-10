import { TURN_RATE } from "../config/balance";
import { S } from "../core/state";
import type { Enemy, Tunnel } from "../core/types";
import { pointAlong } from "../geometry/polyline";
import { gateAhead } from "../towers/gate";
import { tunnelCurve } from "./digger/tunnels";
import { pathScale, roadPos } from "../world/road";

/** At a fork, enemies alternate between the tunnel and the road (diggers always take their dig). */
function takesTunnel(e: Enemy, tunnel: Tunnel): boolean {
  if (e.type === "digger") return true;
  if (!e.tunnelChoice.has(tunnel))
    e.tunnelChoice.set(tunnel, ++tunnel.takenCount % 2 === 1);
  return e.tunnelChoice.get(tunnel)!;
}

/**
 * The next tunnel ahead of `e` that it will take: the furthest-out entry it hasn't passed. A tunnel shut by a
 * standing gate is left to diggers (only they can force a gate).
 */
function nextTunnel(e: Enemy): Tunnel | null {
  const ahead = S.tunnels
    .filter((t) => t.entry <= e.dist + 1e-6)
    .sort((a, b) => b.entry - a.entry);
  for (const t of ahead) {
    if (!t.done) {
      if (e.type === "digger" && t === S.activeDig) return t;
      continue;
    }
    if (e.type !== "digger" && gateAhead(t, 0)) continue;
    if (takesTunnel(e, t)) return t;
  }
  return null;
}

/**
 * Moves `e` by `step` cells along road and tunnels. Diggers stop at the dig front and dig, and smash into
 * gates; anything else meeting a gate turns round and walks back out to the road at the tunnel's entry.
 */
export function advance(e: Enemy, step: number): void {
  for (let guard = 0; guard < 24 && step > 1e-9; guard++) {
    if (e.tunnel && e.backing) {
      const t = e.tunnel;
      if (e.tunnelPos - step > 0) {
        e.tunnelPos -= step;
        break;
      }
      step -= e.tunnelPos;
      e.tunnel = null;
      e.backing = false;
      e.dist = t.entry;
      continue;
    }
    if (e.tunnel) {
      const t = e.tunnel;
      const front = t.done ? t.points.length - 1 : t.dug; // diggers stop at the dig front
      const gate = gateAhead(t, e.tunnelPos); // and everyone at a standing gate before it
      const end = gate && gate.at < front ? gate.at : front;
      if (e.tunnelPos + step < end) {
        e.tunnelPos += step;
        step = 0;
        if (!t.done && end === front && e.tunnelPos >= end - 1)
          e.digging = true; // within a cell of the front: already digging
        break;
      }
      step -= Math.max(0, end - e.tunnelPos);
      e.tunnelPos = end;
      if (end !== front) {
        if (e.type === "digger") {
          e.atGate = gate!.gate; // only a digger forces a gate: it stops and pounds it (poundGate)
          break;
        }
        e.backing = true; // the rest turn back
        continue;
      }
      if (!t.done) {
        e.digging = true;
        break;
      }
      e.tunnel = null;
      e.dist = t.exit;
      continue;
    }
    const t = nextTunnel(e);
    const stop = t ? t.entry : 0;
    // Move in pieces that stay inside one stretch (straight or a cut corner), whose world length per unit of dist differs.
    const k = pathScale(e.dist - 1e-6);
    const lim = Math.max(stop, Math.ceil(e.dist - 0.5 - 1e-9) - 0.5);
    if (e.dist - step / k > lim) {
      e.dist -= step / k;
      step = 0;
      break;
    }
    step -= (e.dist - lim) * k;
    e.dist = lim;
    if (lim > stop) continue;
    if (!t) break;
    e.tunnel = t;
    e.tunnelPos = 0;
  }
}

/**
 * Updates x/y from the enemy's place on road or tunnel. The heading turns towards the path direction at
 * TURN_RATE instead of snapping, so enemies visibly steer through the soft corners.
 */
export function placeOnPath(e: Enemy, dt: number, snapHeading = false): void {
  const p = e.tunnel
    ? pointAlong(tunnelCurve(e.tunnel), e.tunnelPos)
    : roadPos(e.dist);
  e.x = p.x;
  e.y = p.y;
  const heading = e.backing ? p.angle + Math.PI : p.angle; // walking back out faces the entry
  if (snapHeading) e.angle = heading;
  else {
    const diff = ((heading - e.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    e.angle += diff * Math.min(1, dt * TURN_RATE);
  }
  e.remaining = !e.tunnel
    ? e.dist
    : e.backing
      ? e.tunnel.entry + e.tunnelPos
      : e.tunnel.exit + (e.tunnel.points.length - 1 - e.tunnelPos);
}
