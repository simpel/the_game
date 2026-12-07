// Lakes, mountains and grass. Rare, calm, mostly large objects on a half-cell grid (two samples per road cell).
// The world is split into REGION×REGION-cell regions; a region holds at most one object, built from one or two
// overlapping discs and kept well inside the region, so two objects (and so a lake and a mountain) never touch.
// Rules: the road goes round lakes and mountains; diggers tunnel through mountains, not lakes; nothing is built on
// either. Grass is only a look: road, towers and enemies go over it as on any ground.
import { OBJECT_CHANCE, REGION, TERRAIN_CLEAR } from '../config/tuning';
import { S } from '../core/state';
import type { Point, TerrainKind, TerrainObject, TerrainSample } from '../core/types';
import { key, NEIGHBOURS_4 } from '../core/util';
import { contours } from '../geometry/contours';

/** Deterministic per-game random number in [0, 1). */
function hash(x: number, y: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + S.seed * 0.001) * 43758.5453;
  return v - Math.floor(v);
}

/** The object in region (rx, ry), if any. */
export function regionObject(rx: number, ry: number): TerrainObject | null {
  const k = key(rx, ry);
  const cached = S.terrain.regions.get(k);
  if (cached !== undefined) return cached;
  const h = (n: number) => hash(rx * 7.13 + n * 1.7, ry * 3.91 - n * 2.3);

  let obj: TerrainObject | null = null;
  if (h(1) < OBJECT_CHANCE) {
    const big = h(4) ** 2; // most are medium, a few are very big
    const r = 1.8 + big * 5.2;
    const discs = [{ x: 0, y: 0, r }];
    if (h(5) < 0.6) {
      // a second, smaller lobe for a calmer, less round silhouette
      const a = h(6) * Math.PI * 2;
      const d = r * (0.35 + h(7) * 0.25);
      discs.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: r * (0.55 + h(8) * 0.25) });
    }
    const extent = Math.max(...discs.map((d) => Math.hypot(d.x, d.y) + d.r));
    const room = Math.max(0, REGION / 2 - 1.5 - extent); // keeps every object off the region border
    const cx = (rx + 0.5) * REGION + (h(2) * 2 - 1) * room;
    const cy = (ry + 0.5) * REGION + (h(3) * 2 - 1) * room;
    if (Math.hypot(cx, cy) > TERRAIN_CLEAR + extent)
      obj = { kind: h(9) < 0.3 ? 'lake' : h(9) < 0.6 ? 'mtn' : 'grass', discs: discs.map((d) => ({ x: cx + d.x, y: cy + d.y, r: d.r })) };
  }
  S.terrain.regions.set(k, obj);
  return obj;
}

/** Raw sample at half-grid point (gx, gy) = world (gx/2, gy/2). Level by how deep inside the discs it is. */
function rawSample(gx: number, gy: number): TerrainSample {
  const k = key(gx, gy);
  const cached = S.terrain.raw.get(k);
  if (cached !== undefined) return cached;
  const x = gx / 2;
  const y = gy / 2;
  const rx = Math.floor(x / REGION);
  const ry = Math.floor(y / REGION);
  let v: TerrainSample = 0;
  for (let i = -1; i <= 1 && !v; i++)
    for (let j = -1; j <= 1; j++) {
      const o = regionObject(rx + i, ry + j);
      if (!o) continue;
      let f = 0; // 1 at a disc's centre, 0 at its rim
      for (const d of o.discs) f = Math.max(f, 1 - Math.hypot(x - d.x, y - d.y) / d.r);
      if (f > 0) {
        v = { kind: o.kind, level: 1 + (f > 0.4 ? 1 : 0) + (f > 0.72 ? 1 : 0) };
        break;
      }
    }
  S.terrain.raw.set(k, v);
  return v;
}

/** Sample with spurs removed: a level only counts where at least two neighbours share it (calm outlines). */
export function terrainSample(gx: number, gy: number): TerrainSample {
  const k = key(gx, gy);
  const cached = S.terrain.smooth.get(k);
  if (cached !== undefined) return cached;
  const raw = rawSample(gx, gy);
  let v: TerrainSample = 0;
  if (raw) {
    let level = raw.level;
    for (; level > 0; level--) {
      let n = 0;
      for (const [dx, dy] of NEIGHBOURS_4) {
        const o = rawSample(gx + dx, gy + dy);
        if (o && o.kind === raw.kind && o.level >= level) n++;
      }
      if (n >= 2) break;
    }
    v = level ? { kind: raw.kind, level } : 0;
  }
  S.terrain.smooth.set(k, v);
  return v;
}

/** Blocking terrain on road cell (x, y): if any of its 9 samples is lake or mountain ('lake' wins). Grass doesn't count. */
export function terrainAt(x: number, y: number): TerrainKind | 0 {
  const k = key(x, y);
  const cached = S.terrain.cells.get(k);
  if (cached !== undefined) return cached;
  let t: TerrainKind | 0 = 0;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const v = terrainSample(2 * x + dx, 2 * y + dy);
      if (v && v.kind !== 'grass' && (v.kind === 'lake' || !t)) t = v.kind;
    }
  S.terrain.cells.set(k, t);
  return t;
}

/** An object's outline loops for levels 1..3 (computed once). */
export function objectOutlines(o: TerrainObject): Point[][][] {
  if (o.outlines) return o.outlines;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const d of o.discs) {
    x0 = Math.min(x0, d.x - d.r);
    x1 = Math.max(x1, d.x + d.r);
    y0 = Math.min(y0, d.y - d.r);
    y1 = Math.max(y1, d.y + d.r);
  }
  const [gx0, gx1, gy0, gy1] = [Math.floor(x0 * 2) - 2, Math.ceil(x1 * 2) + 2, Math.floor(y0 * 2) - 2, Math.ceil(y1 * 2) + 2];
  o.outlines = [0, 1, 2].map((i) =>
    contours((gx, gy) => {
      const v = terrainSample(gx, gy);
      return !!v && v.kind === o.kind && v.level > i;
    }, gx0, gx1, gy0, gy1),
  );
  return o.outlines;
}
