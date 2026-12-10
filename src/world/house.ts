// The home base's plan: a four-floor house with a footprint of five or more sides, picked per seed.
// Pure geometry (no canvas): the sim fires the guard gun from its roof, so the plan comes from the run's
// seed, and a replay of the run builds the same house.
import { SHOWN_MAX } from "../towers/branches";
import { DEPOT_RADIUS, ROAD_WIDTH } from "../config/balance";
import { mulberry32 } from "../core/rng";
import { S } from "../core/state";
import type { Point } from "../core/types";
import { hypot } from "../core/dmath";

/**
 * Footprints in half-size units (y down), all with five or more sides. The upper floor is a
 * simpler block (`UPPER`) set on the solid part of the roof: centred at `at`, scaled by `s`.
 * `gun` is the turret's own place on the ground floor's roof, part of the plan: well in from every
 * edge and clear of the upper block. The house is turned so this spot faces the road.
 */
const SHAPES: { pts: number[][]; at: number[]; s: number; gun: number[] }[] = [
  {
    pts: [
      [-1, -0.45],
      [0, -1],
      [1, -0.45],
      [1, 1],
      [-1, 1],
    ],
    at: [0, 0.35],
    s: 0.5,
    gun: [0, -0.5],
  }, // gable: gun under the gable's peak
  {
    pts: [
      [-1, -1],
      [0.15, -1],
      [0.15, -0.1],
      [1, -0.1],
      [1, 1],
      [-1, 1],
    ],
    at: [-0.45, 0.3],
    s: 0.48,
    gun: [0.57, 0.45],
  }, // L: gun on the short arm
  {
    pts: [
      [-0.6, -1],
      [0.6, -1],
      [1, -0.4],
      [1, 1],
      [-1, 1],
      [-1, -0.4],
    ],
    at: [0, 0.3],
    s: 0.5,
    gun: [0, -0.6],
  }, // cut corners: gun at the front
  {
    pts: [
      [-1, -0.8],
      [1, -0.8],
      [1, 0.55],
      [0.4, 0.55],
      [0.4, 1],
      [-0.4, 1],
      [-0.4, 0.55],
      [-1, 0.55],
    ],
    at: [0, -0.25],
    s: 0.5,
    gun: [0, 0.62],
  }, // porch: gun over the porch
  {
    pts: [
      [-1, -1],
      [-0.3, -1],
      [-0.3, -0.35],
      [0.3, -0.35],
      [0.3, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
    at: [0, 0.4],
    s: 0.42,
    gun: [-0.65, -0.62],
  }, // courtyard: gun on a wing
  {
    pts: [
      [-1, -1],
      [1, -1],
      [1, -0.15],
      [0.45, -0.15],
      [0.45, 1],
      [-0.45, 1],
      [-0.45, -0.15],
      [-1, -0.15],
    ],
    at: [0, -0.6],
    s: 0.36,
    gun: [0, 0.55],
  }, // T: gun on the stem
];
/** Upper-floor blocks, five or six sides. */
const UPPER: number[][][] = [
  [
    [-1, -0.3],
    [0, -1],
    [1, -0.3],
    [1, 1],
    [-1, 1],
  ], // gable
  [
    [-0.55, -1],
    [0.55, -1],
    [1, -0.5],
    [1, 1],
    [-1, 1],
    [-1, -0.5],
  ], // cut corners
];

/** Roof and wall colours, none used by a tower or enemy: the ground floor's roof a shade darker than the top one, walls darker still. */
const COLORS = [
  { roof: "#3fa39a", lowRoof: "#39958c", side: "#2c7a73" }, // teal
  { roof: "#d65c7a", lowRoof: "#c7526f", side: "#a6435d" }, // rose
  { roof: "#5d6cc0", lowRoof: "#5562b1", side: "#434f94" }, // indigo
  { roof: "#b89b3e", lowRoof: "#a98e37", side: "#8c7428" }, // ochre
];

export interface Floor {
  outline: Point[];
  /** Wall height on screen: how far its roof sits above its base. */
  rise: number;
}

export interface HouseLook {
  /** The game it was picked for: a new game (new S) picks a new house. */
  game: object;
  /** Picked knowing the road's direction (before the road has a first cell it may be picked again). */
  fitted: boolean;
  /** Top floor's roof. */
  roof: string;
  /** Ground floor's roof, a shade darker. */
  lowRoof: string;
  side: string;
  /** Corner rounding, in cells. */
  corner: number;
  ground: Floor;
  upper: Floor;
  /** All four floors, bottom up: the ground floor, then the upper block, then two smaller ones on it. */
  floors: Floor[];
  /** Each floor's roof colour, bottom up: from `lowRoof` to `roof`. */
  roofs: string[];
  /** Where the guard gun stands: on the ground floor's roof, on the road side, clear of the floors above. */
  gun: Point;
}

/** `a` → `b` by t, for #rrggbb colours. */
function mix(a: string, b: string, t: number): string {
  const c = (s: string, i: number) =>
    parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return (
    "#" +
    [0, 1, 2]
      .map((i) =>
        Math.round(c(a, i) + (c(b, i) - c(a, i)) * t)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** `outline` scaled by k round its own centre. */
function shrink(outline: Point[], k: number): Point[] {
  const cx = outline.reduce((a, p) => a + p.x, 0) / outline.length;
  const cy = outline.reduce((a, p) => a + p.y, 0) / outline.length;
  return outline.map((p) => ({
    x: cx + (p.x - cx) * k,
    y: cy + (p.y - cy) * k,
  }));
}

let look: HouseLook | null = null;

/** Even-odd test: is `p` inside polygon `poly`? */
function inside(p: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      hit = !hit;
  }
  return hit;
}

/** True if the footprint covers the road's last stretch into the house, edge to edge, so the road ends inside it. */
function coversRoad(outline: Point[], dir: Point | null): boolean {
  if (!dir) return true;
  const half = ROAD_WIDTH / 2 + 0.02;
  for (let t = 0; t <= DEPOT_RADIUS * 0.9; t += 0.05)
    for (const s of [-half, 0, half])
      if (
        !inside({ x: dir.x * t - dir.y * s, y: dir.y * t + dir.x * s }, outline)
      )
        return false;
  return true;
}

/** Shortest distance from p to the polygon's edges. */
function edgeDistance(p: Point, poly: Point[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
    best = Math.min(best, hypot(p.x - a.x - dx * t, p.y - a.y - dy * t));
  }
  return best;
}

const GUN_EDGE = 0.27; // the turret's room from the roof's edge: never right on it
const GUN_CLEAR = 0.2; // …and from the floors above, on the roof

/**
 * Whether the gun fits at `p` on the ground floor's roof: well in from its edges, clear of the upper
 * floors, and not under any of them as they rise on screen (a floor south of the gun rises up over it).
 */
function gunFits(p: Point, ground: Point[], uppers: Floor[]): boolean {
  if (!inside(p, ground) || edgeDistance(p, ground) < GUN_EDGE) return false;
  let top = 0;
  for (const f of uppers) {
    top += f.rise;
    if (inside(p, f.outline) || edgeDistance(p, f.outline) < GUN_CLEAR)
      return false;
    for (let h = 0.05; h <= top; h += 0.05)
      if (inside({ x: p.x, y: p.y + h }, f.outline)) return false;
  }
  return true;
}

/** The direction the road leaves the house, once it has a first cell. */
function roadDir(): Point | null {
  const [a, b] = S.road;
  if (!b) return null;
  const l = hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
}

/** This game's house. */
export function house(): HouseLook {
  const dir = roadDir();
  if (look?.game === S && (look.fitted || !dir)) return look;
  // a random shape in a random quarter turn and mirror, among those the road runs into edge to edge
  // and whose gun spot faces the road with room round it; the upper floors shrink if they must
  const rand = mulberry32(S.seed * 7919 + 3); // a fresh stream per pick, so picking again picks the same house
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
  const shuffle = <T>(xs: readonly T[]): T[] =>
    xs
      .map((x) => [rand(), x] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, x]) => x);
  const R = DEPOT_RADIUS;
  const rise = 0.15 + rand() * 0.05;
  const colors = pick(COLORS);
  const template = pick(UPPER);
  const toRoad = dir ?? { x: 0, y: 1 };
  const plan = (
    sh: (typeof SHAPES)[number],
    o: (p: number[]) => Point,
    k: number,
  ) => {
    const scale = (p: Point): Point => ({ x: p.x * R, y: p.y * R });
    const at = o(sh.at);
    // the upper floor sits on the solid part of the roof, nudged up-left so its shadow falls on the roof below
    const block = template
      .map(o)
      .map((p) => ({
        x: (p.x * sh.s * k + at.x) * R - 0.04,
        y: (p.y * sh.s * k + at.y) * R - 0.04,
      }));
    const ground = { outline: sh.pts.map(o).map(scale), rise };
    const uppers = [
      { outline: block, rise: rise * 0.85 },
      { outline: shrink(block, 0.7), rise: rise * 0.75 },
      { outline: shrink(block, 0.45), rise: rise * 0.65 },
    ];
    return { ground, uppers, gun: scale(o(sh.gun)) };
  };
  let chosen: ReturnType<typeof plan> | null = null;
  let fallback: ReturnType<typeof plan> | null = null;
  search: for (const sh of shuffle(SHAPES))
    for (const [turn, flip] of shuffle(
      [0, 1, 2, 3].flatMap((t) => [
        [t, 1],
        [t, -1],
      ]),
    )) {
      const o = ([x, y]: number[]): Point => {
        let p = { x: x * flip, y };
        for (let i = 0; i < turn; i++) p = { x: -p.y, y: p.x };
        return p;
      };
      if (
        !coversRoad(
          sh.pts.map(o).map((p) => ({ x: p.x * R, y: p.y * R })),
          dir,
        )
      )
        continue;
      fallback ??= plan(sh, o, 0.6);
      const g = o(sh.gun);
      if (g.x * toRoad.x + g.y * toRoad.y < 0.15) continue; // the gun's side must face the road
      for (const k of [1, 0.85, 0.7]) {
        const p = plan(sh, o, k);
        if (gunFits(p.gun, p.ground.outline, p.uppers)) {
          chosen = p;
          break search;
        }
      }
    }
  const { ground, uppers, gun } =
    chosen ?? fallback ?? plan(SHAPES[0], ([x, y]) => ({ x, y }), 0.6);
  const second = uppers[0];
  look = {
    game: S,
    fitted: !!dir,
    ...colors,
    corner: 0.05 + rand() * 0.07,
    ground,
    upper: second,
    floors: [ground, ...uppers],
    roofs: [0, 1, 2, 3].map((i) => mix(colors.lowRoof, colors.roof, i / 3)),
    gun,
  };
  return look;
}

/** The gun's floors: each level stacks one this high on the roof. */
export const GUN_FLOOR = 0.08;
const FLOORS = 4;
const STEPS = 3;

/**
 * How much of each floor stands (0..1, bottom up) at the current lives: four floors, each breaking down
 * in three steps (twelve in all), the top floor first; the ground floor always keeps its last third.
 * The renderer eases toward these; the sim uses them as they are.
 */
export function floorsStanding(): number[] {
  const hp = Math.min(1, Math.max(0, S.lives / S.maxLives));
  const lost = Math.min(
    FLOORS * STEPS - 1,
    Math.floor((1 - hp) * FLOORS * STEPS + 1e-6),
  ); // steps broken, top floor first
  return Array.from(
    { length: FLOORS },
    (_, i) =>
      (STEPS - Math.min(STEPS, Math.max(0, lost - (FLOORS - 1 - i) * STEPS))) /
      STEPS,
  );
}

/** Where the guard gun's shots start: the top of its stack on the ground floor's roof. */
export function gunTop(level: number): Point {
  const h = house();
  return {
    x: h.gun.x,
    y:
      h.gun.y -
      h.ground.rise * floorsStanding()[0] -
      GUN_FLOOR * Math.min(level, SHOWN_MAX),
  }; // the drawn stack stops at SHOWN_MAX floors
}
