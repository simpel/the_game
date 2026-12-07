import { DEPOT_CLEAR } from '../config/tuning';
import { S } from '../core/state';
import { key, parseKey } from '../core/util';
import { terrainAt } from './terrain';

/**
 * Towers go on any open cell: not on road, dug tunnel, lakes or mountains, the enemy entry (3×3),
 * or within DEPOT_CLEAR of the depot. Call after anything that changes those.
 */
export function refreshBuildSpots(): void {
  const dug = new Set<string>();
  for (const t of S.tunnels) for (const c of t.cells.slice(0, t.done ? t.cells.length : t.dug)) dug.add(key(c.x, c.y));
  const entry = S.road[S.road.length - 1];
  const extra = S.buildSpots.extra; // survives refreshes (a tower being moved keeps its own cell)

  const ok = (x: number, y: number): boolean => {
    const k = key(x, y);
    if (S.roadSet.has(k) || S.towerAt.has(k) || dug.has(k) || terrainAt(x, y)) return false;
    if (x * x + y * y <= DEPOT_CLEAR * DEPOT_CLEAR) return false;
    if (Math.abs(x - entry.x) <= 1 && Math.abs(y - entry.y) <= 1) return false;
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
