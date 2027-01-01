import { BUILD_REACH, DEPOT_CLEAR } from "../config/balance";
import type { Point } from "../core/types";
import { S } from "../core/state";
import { key, parseKey } from "../core/util";
import { gateReserved } from "../towers/gate";
import { roadSeals } from "./road";
import { grassAt, terrainAt } from "./terrain";

/**
 * Towers go on open cells within BUILD_REACH of the road, where gunners can reach them (a dug tunnel opens no spots
 * beside it; it takes only gates, towers/gate): not on road, dug tunnel, lakes, mountains or grass, the enemy entry (3×3), within DEPOT_CLEAR of the depot, or where they would shut the
 * road's end in (`roadSeals`).
 * Call after anything that changes those.
 */
export function refreshBuildSpots(): void {
  const dug = new Set<string>();
  for (const t of S.tunnels)
    for (const c of t.cells.slice(0, t.done ? t.cells.length : t.dug)) dug.add(key(c.x, c.y));
  const near = withinReach(S.road);
  const entry = S.road[S.road.length - 1];
  const seals = roadSeals();
  const extra = S.buildSpots.extra; // survives refreshes (a tower being moved keeps its own cell)

  const ok = (x: number, y: number): boolean => {
    const k = key(x, y);
    if (!near.has(k)) return false;
    if (S.roadSet.has(k) || S.towerAt.has(k) || dug.has(k) || terrainAt(x, y) || grassAt(x, y))
      return false;
    if (x * x + y * y <= DEPOT_CLEAR * DEPOT_CLEAR) return false;
    if (Math.abs(x - entry.x) <= 1 && Math.abs(y - entry.y) <= 1) return false;
    if (gateReserved(x, y)) return false; // a gate's lookout post goes there
    if (seals.has(k)) return false; // the road must always be able to grow
    return true;
  };

  S.buildSpots = {
    extra,
    ok,
    has(k) {
      if (extra.has(k)) return true;
      const p = parseKey(k);
      return ok(p.x, p.y);
    },
    add(k) {
      extra.add(k);
    },
    delete(k) {
      extra.delete(k);
    },
  };
}

/** Cells within BUILD_REACH (straight-line) of any of `sources`. */
function withinReach(sources: Point[]): Set<string> {
  const out = new Set<string>();
  const R = BUILD_REACH;
  const offsets: [number, number][] = [];
  for (let dx = -R; dx <= R; dx++)
    for (let dy = -R; dy <= R; dy++)
      if (dx * dx + dy * dy <= R * R) offsets.push([dx, dy]);
  const seen = new Set<string>();
  for (const p of sources) {
    const k = key(p.x, p.y);
    if (seen.has(k)) continue;
    seen.add(k);
    for (const [dx, dy] of offsets) out.add(key(p.x + dx, p.y + dy));
  }
  return out;
}
