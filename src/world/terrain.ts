// Lakes, mountains and grass. Rare, calm, mostly large objects. Each is one octagon: a box with its corners cut at
// 45°, so at most 8 sides, straight or diagonal like the road. Its deeper levels (deep water, ridge and snow,
// woods) are octagons of their own, each kept clear inside the one around it. The world is split into REGION×REGION-cell regions; a region holds at most
// one object, kept well inside the region, so two objects (and so a lake and a mountain) never touch.
// Rules: the road goes round lakes and mountains; diggers tunnel through mountains, not lakes; nothing is built on
// either. Grass is only a look: road, towers and enemies go over it as on any ground.
import { OBJECT_CHANCE, REGION, TERRAIN_CLEAR } from "../config/balance";
import { S } from "../core/state";
import type {
  Octagon,
  Point,
  TerrainKind,
  TerrainObject,
  TerrainSample,
} from "../core/types";
import { key } from "../core/util";
import { hypot, sin } from "../core/dmath";

/** Deterministic per-game random number in [0, 1). */
function hash(x: number, y: number): number {
  const v = sin(x * 127.1 + y * 311.7 + S.seed * 0.001) * 43758.5453;
  return v - Math.floor(v);
}

const snap = (v: number) => Math.round(v * 2) / 2; // half-cell grid, like the samples
const snapUp = (v: number) => Math.ceil(v * 2 - 1e-9) / 2;

/**
 * A deeper level inside octagon `p`, with a shape of its own: each side moved in by its own amount (so it sits
 * off-centre) and its own corner cuts, raised where needed so it keeps clear of `p` all round. `r` rolls 0..1.
 * Null once it would be too small to see.
 */
function innerOf(p: Octagon, r: (n: number) => number): Octagon | null {
  const base = Math.max(0.5, (Math.min(p.x1 - p.x0, p.y1 - p.y0) / 2) * 0.32);
  const [dl, dt, dr, db] = [0, 1, 2, 3].map((n) =>
    Math.max(0.5, snap(base * (0.5 + r(n)))),
  );
  const o: Octagon = {
    x0: p.x0 + dl,
    y0: p.y0 + dt,
    x1: p.x1 - dr,
    y1: p.y1 - db,
    cut: [0, 0, 0, 0],
  };
  const w = o.x1 - o.x0;
  const h = o.y1 - o.y0;
  if (w < 1 || h < 1) return null;
  const gap = Math.min(dl, dt, dr, db); // the narrowest ring along the straight sides; the cut corners keep at least that
  const max = Math.min(w, h) / 2;
  // the least cut that keeps this corner `gap` inside the parent's cut (measured across the 45° line)
  const need = [
    p.cut[0] - dl - dt,
    p.cut[1] - dr - dt,
    p.cut[2] - dr - db,
    p.cut[3] - dl - db,
  ].map((c) => c + gap * Math.SQRT2);
  for (let k = 0; k < 4; k++) {
    const c = Math.max(snapUp(need[k]), snap(max * (0.15 + r(4 + k) * 0.8)));
    if (c > max) return null; // no room for a corner that clear
    o.cut[k] = Math.max(0, c);
  }
  return o;
}

/** The object in region (rx, ry), if any. */
export function regionObject(rx: number, ry: number): TerrainObject | null {
  const k = key(rx, ry);
  const cached = S.terrain.regions.get(k);
  if (cached !== undefined) return cached;
  const h = (n: number) => hash(rx * 7.13 + n * 1.7, ry * 3.91 - n * 2.3);

  let obj: TerrainObject | null = null;
  if (h(1) < OBJECT_CHANCE) {
    const big = h(4) * h(4); // most are medium, a few are very big
    const r = 2.2 + big * 6;
    const hw = r * (0.75 + h(5) * 0.5); // a little wider or taller than round
    const hh = r * (0.75 + h(6) * 0.5);
    const room = Math.max(0, REGION / 2 - 1.5 - Math.max(hw, hh)); // keeps every object off the region border
    const cx = (rx + 0.5) * REGION + (h(2) * 2 - 1) * room;
    const cy = (ry + 0.5) * REGION + (h(3) * 2 - 1) * room;
    if (hypot(cx, cy) > TERRAIN_CLEAR + hypot(hw, hh)) {
      const box = {
        x0: snap(cx - hw),
        x1: snap(cx + hw),
        y0: snap(cy - hh),
        y1: snap(cy + hh),
      };
      const m = Math.min(box.x1 - box.x0, box.y1 - box.y0) / 2;
      // each corner cut from a quarter to almost all of the shorter half-side: from boxy to nearly round
      const cut = [7, 8, 10, 11].map((n) =>
        snap(m * (0.25 + h(n) * 0.7)),
      ) as Octagon["cut"];
      const outer: Octagon = { ...box, cut };
      const levels = [outer];
      for (let l = 1; l < 3; l++) {
        const o = innerOf(levels[l - 1], (n) => h(20 + l * 10 + n));
        if (!o) break;
        levels.push(o);
      }
      obj = {
        kind: h(9) < 0.3 ? "lake" : h(9) < 0.6 ? "mtn" : "grass",
        levels,
      };
    }
  }
  S.terrain.regions.set(k, obj);
  return obj;
}

/** Is world point (x, y) inside the octagon? */
function inside(o: Octagon, x: number, y: number): boolean {
  if (x < o.x0 || x > o.x1 || y < o.y0 || y > o.y1) return false;
  const [tl, tr, br, bl] = o.cut;
  return (
    x - o.x0 + (y - o.y0) >= tl &&
    o.x1 - x + (y - o.y0) >= tr &&
    o.x1 - x + (o.y1 - y) >= br &&
    x - o.x0 + (o.y1 - y) >= bl
  );
}

/** Sample at half-grid point (gx, gy) = world (gx/2, gy/2): the object's kind, and how many of its levels hold it. */
function terrainSample(gx: number, gy: number): TerrainSample {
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
      const level = o.levels.filter((l) => inside(l, x, y)).length;
      if (level) {
        v = { kind: o.kind, level };
        break;
      }
    }
  S.terrain.raw.set(k, v);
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
      if (v && v.kind !== "grass" && (v.kind === "lake" || !t)) t = v.kind;
    }
  S.terrain.cells.set(k, t);
  return t;
}

/** Whether any of the cell's 9 samples is grass: the road and diggers cross it, but nothing is built on it. */
export function grassAt(x: number, y: number): boolean {
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const v = terrainSample(2 * x + dx, 2 * y + dy);
      if (v && v.kind === "grass") return true;
    }
  return false;
}

/** The octagon's corners, clockwise from the top-left cut; a cut of 0 leaves a square corner (one point). */
function octagonPoints(o: Octagon): Point[] {
  const [tl, tr, br, bl] = o.cut;
  const pts: Point[] = [
    { x: o.x0, y: o.y0 + tl },
    { x: o.x0 + tl, y: o.y0 },
    { x: o.x1 - tr, y: o.y0 },
    { x: o.x1, y: o.y0 + tr },
    { x: o.x1, y: o.y1 - br },
    { x: o.x1 - br, y: o.y1 },
    { x: o.x0 + bl, y: o.y1 },
    { x: o.x0, y: o.y1 - bl },
  ];
  return pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 1e-6; // drop doubles where a cut is 0 or meets the next
  });
}

/** An object's outline per level (one loop each, at most 8 sides), computed once. */
export function objectOutlines(o: TerrainObject): Point[][][] {
  o.outlines ??= o.levels.map((l) => [octagonPoints(l)]);
  return o.outlines;
}
