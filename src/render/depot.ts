import { PALETTE } from "../config/palette";
import { DEPOT_RADIUS, WALL_GAP } from "../config/balance";
import type { Point } from "../core/types";
import { on } from "../core/events";
import { S } from "../core/state";
import { clamp } from "../core/util";
import { depotStats, fieldRangeAt, guardBarrel } from "../towers/stats";
import { shown } from "../towers/branches";
import { ctx } from "./canvas";
import {
  addFloorPath,
  fillSweep,
  house,
  type Floor,
  type HouseLook,
} from "./house";
import { floorsStanding, GUN_FLOOR } from "../world/house";
import { yard, YARD_HALF } from "../sim/heli";
import { APRON_CORNER, apronOutline } from "./heli";
import {
  castOutlineShadow,
  castRingShadow,
  DIR,
  SHADOW_COLOR,
} from "./shadows";

/** Shadow length of the whole house on the ground, and of the upper floor on the roof below. */
const HEIGHT = 1.9;
const UPPER_SHADOW = 0.4;

/**
 * The house tears down as lives drop: four floors, each breaking down in three steps (twelve in all),
 * the top floor first; healing builds it back. Heights ease toward their target on the always-running
 * clock, so floors sink and rise, never pop. The ground floor always keeps its last third.
 */
const intact = { game: null as unknown, k: [1, 1, 1, 1], at: 0 };
export function standing(): number[] {
  if (intact.game !== S)
    Object.assign(intact, { game: S, k: [1, 1, 1, 1], at: S.clock });
  const target = floorsStanding();
  const ease = 1 - Math.exp(-Math.min(0.1, S.clock - intact.at) * 5);
  intact.at = S.clock;
  for (let i = 0; i < intact.k.length; i++)
    intact.k[i] += (target[i] - intact.k[i]) * ease;
  return intact.k;
}

/** Wall height of the whole house as it stands. */
const standingHeight = (look: HouseLook, k: number[]): number =>
  look.floors.reduce((a, f, i) => a + f.rise * k[i], 0);

/** A floor at `k` of its height. */
const sunk = (f: Floor, k: number): Floor => ({
  outline: f.outline,
  rise: f.rise * k,
});

/**
 * Upgrades on the house build themselves up instead of showing a progress bar. `building(b)` is how
 * far an upgrade of branch b has got (0..1), or null when none is running.
 */
export function building(b: string): number | null {
  const job = S.depot.job;
  return job?.branch === b ? clamp(1 - job.left / job.duration, 0, 1) : null;
}
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const backOut = (t: number): number =>
  1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
/** Progress f split into n stages done one after another; stage i's share of f, eased, 0..1. */
export const stage = (f: number, n: number, i: number, ease = easeOut): number =>
  ease(clamp(f * n - i, 0, 1));

export function depotShadow(): void {
  const h = house();
  const k = standing();
  const full = h.floors.reduce((a, f) => a + f.rise, 0);
  castOutlineShadow(
    h.ground.outline,
    h.corner,
    HEIGHT * (standingHeight(h, k) / full),
  );
  wallShadow(h);
}

/** The slow field round the house, on the ground under its shadow. */
export function drawDepotGround(): void {
  let field = depotStats().fieldRange;
  const f = building("field");
  if (f !== null) {
    // the zone grows out to its next size (from the house's edge the first time)
    const lvl = S.depot.upgrades.field;
    const from = lvl ? fieldRangeAt(lvl) : DEPOT_RADIUS;
    field = from + (fieldRangeAt(lvl + 1) - from) * easeOut(f);
  }
  if (field) {
    ctx.beginPath();
    ctx.arc(0, 0, field, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(74,144,184,.1)"; // fill only, no border
    ctx.fill();
  }
  drawAlarm();
}

/**
 * The house's alarm, once it has taken damage: a red pulse on the ground under it, one per beat of the sim's
 * alarm (enemies/lifecycle.ts tickAlarm), so it comes faster as health drops and stops when the game does.
 * Each pulse swells out from the house and fades; deeper red as the danger grows. Looks only, on `S.clock`.
 */
const pulses: { at: number; danger: number; game: unknown }[] = [];
on("alarm", (danger) => {
  pulses.push({ at: S.clock, danger, game: S });
  if (pulses.length > 6) pulses.shift();
});
const PULSE = 1.1; // seconds one pulse takes to swell and fade
function drawAlarm(): void {
  const base = DEPOT_RADIUS + 0.2;
  for (const p of pulses) {
    const t = (S.clock - p.at) / PULSE;
    if (p.game !== S || t < 0 || t >= 1) continue;
    const r = base + t * (0.9 + p.danger * 0.8);
    const alpha = (0.18 + 0.32 * p.danger) * (1 - t) * (1 - t);
    const g = ctx.createRadialGradient(0, 0, base * 0.4, 0, 0, r);
    g.addColorStop(0, `rgba(224,60,40,${alpha})`);
    g.addColorStop(0.75, `rgba(224,60,40,${alpha * 0.8})`);
    g.addColorStop(1, "rgba(224,60,40,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** One floor: its walls (the base swept up to the roof), then the roof. Leaves the context translated to the roof. */
function drawFloor(f: Floor, look: HouseLook, roof: string): void {
  ctx.fillStyle = look.side;
  fillSweep(ctx, f.outline, look.corner, 0, -f.rise);
  ctx.translate(0, -f.rise);
  ctx.fillStyle = roof;
  ctx.beginPath();
  addFloorPath(ctx, f.outline, look.corner);
  ctx.fill();
}

/**
 * The gun is built like a tower: a stack of round floors, one per level, each a little smaller,
 * dark, with a light eye that turns to its target. Each level also makes it wider. It stands on a
 * flat light pad, its place on the roof.
 */
export const GUN_SHRINK = 0.13;
const GUN_SIDE = "#26262b";
export const gunRadius = (level: number): number => guardBarrel(level);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The gun's spot on the ground floor's roof (see house.ts), raised by that floor as it stands. */
function roofSpot(look: HouseLook): Point {
  return { x: look.gun.x, y: look.gun.y - look.ground.rise * standing()[0] };
}

/**
 * The missile launcher on the roof (the guard branch). Building it: the first time the pad appears, the first floor grows up
 * and the eye opens; a later level widens the stack and grows its new floor on top.
 */
function drawGun(look: HouseLook): void {
  const d = S.depot;
  const f = building("guard");
  const lvl = d.upgrades.guard;
  if (!lvl && f === null) return;
  const next = shown(f === null ? lvl : lvl + 1); // floors stop growing past SHOWN_MAX
  const first = !lvl;
  const pad = first && f !== null ? stage(f, 3, 0) : 1;
  const grow = f === null ? 1 : first ? stage(f, 3, 1) : easeOut(f); // the newest floor's height
  const eye = first && f !== null ? stage(f, 3, 2, backOut) : 1;
  const r0 = first
    ? gunRadius(1)
    : lerp(gunRadius(lvl), gunRadius(next), f === null ? 1 : easeOut(f));

  const spot = roofSpot(look);
  const shake = Math.sin(S.time * 60) * 0.06 * S.depotHit;
  const x0 = spot.x + shake;
  // the pad: flat on the roof, a little wider than the gun at its biggest
  if (pad > 0.01) {
    const h = (gunRadius(3) + 0.05) * (0.6 + 0.4 * pad);
    ctx.globalAlpha = pad;
    ctx.fillStyle = PALETTE.road;
    ctx.beginPath();
    ctx.roundRect(x0 - h, spot.y - h, h * 2, h * 2, 0.07);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (grow < 0.01 && first) return;
  const ca = Math.cos(d.angle);
  const sa = Math.sin(d.angle);
  const k = d.kick;
  const x = x0 - ca * k * 0.05;
  let y = spot.y - sa * k * 0.05;
  // a soft shadow on the pad
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = SHADOW_COLOR;
  ctx.beginPath();
  ctx.arc(x + DIR.x * 0.07 * next, y + DIR.y * 0.07 * next, r0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // the floors, bottom up: side swept up, then the top
  let r = r0;
  for (let i = 0; i < next; i++) {
    const newest = i === next - 1 && f !== null;
    const h = GUN_FLOOR * (newest ? grow : 1);
    const rf = r0 * (1 - GUN_SHRINK * i) * (newest ? 0.7 + 0.3 * grow : 1);
    ctx.fillStyle = GUN_SIDE;
    ctx.beginPath();
    for (let t = 0; t < h; t += 0.02) {
      ctx.moveTo(x + rf, y - t);
      ctx.arc(x, y - t, rf, 0, Math.PI * 2);
    }
    ctx.fill();
    y -= h;
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(x, y, rf, 0, Math.PI * 2);
    ctx.fill();
    r = rf;
  }
  // the launcher on top: a plain light rack, longer than it is wide and reaching out in front, so you see it
  // turn toward its target
  if (eye > 0.01) {
    const L = r * 2.2 * eye;
    const W = r * 1.45 * eye;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(d.angle);
    ctx.translate(r * 0.3 - k * r * 0.25, 0); // reaches out in front; kicks back when it fires
    ctx.fillStyle = GUN_SIDE;
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2 + 0.025, L, W, W * 0.3);
    ctx.fill();
    ctx.fillStyle = PALETTE.road;
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, W * 0.3);
    ctx.fill();
    ctx.restore();
  }
  if (k > 0.55) {
    ctx.globalAlpha = k;
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath();
    ctx.arc(x + ca * (r + 0.1), y + sa * (r + 0.1), 0.08 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/**
 * A hit on the house flashes red: a glow on the ground that fades and a ring that rushes out from it.
 * On the always-running clock (looks only, nothing in the rules reads it). Only when the house loses health:
 * a hit the wall takes shows on the wall alone.
 */
const FLASH = 0.7;
const flash = { game: null as unknown, at: -9, lives: Infinity };
on("depotHit", () => {
  const lost = flash.game === S && S.lives < flash.lives;
  Object.assign(flash, { game: S, lives: S.lives }, lost ? { at: S.clock } : {});
});
export function drawHitFlash(): void {
  if (flash.game !== S) Object.assign(flash, { game: S, lives: S.lives, at: -9 }); // a new game: start from its lives
  const t = (S.clock - flash.at) / FLASH;
  if (flash.game !== S || t < 0 || t >= 1) return;
  const fade = 1 - t;
  const r = DEPOT_RADIUS + WALL_GAP + 0.3;
  ctx.save();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.3);
  g.addColorStop(0, `rgba(224,60,40,${0.55 * fade})`);
  g.addColorStop(1, "rgba(224,60,40,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(224,60,40,${0.8 * fade})`;
  ctx.lineWidth = 0.12 * fade + 0.03;
  ctx.beginPath();
  ctx.arc(0, 0, r + t * 1.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The home base: a two-floor house picked anew each game (see house.ts), with its status floating above. */
export function drawDepot(): void {
  const look = house();
  drawHitFlash();
  ctx.save();
  ctx.translate(Math.sin(S.time * 60) * 0.06 * S.depotHit, 0);
  const k = standing();
  look.floors.forEach((f, i) => {
    if (k[i] < 0.02) return;
    if (i > 0) {
      // this floor's shadow on the roof below (the context sits on that roof)
      ctx.save();
      ctx.beginPath();
      addFloorPath(ctx, look.floors[i - 1].outline, look.corner);
      ctx.clip();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = SHADOW_COLOR;
      const len = UPPER_SHADOW * k[i] * (f.rise / look.ground.rise);
      fillSweep(ctx, f.outline, look.corner, DIR.x * len, DIR.y * len);
      ctx.restore();
    }
    drawFloor(sunk(f, k[i]), look, look.roofs[i]);
  });
  ctx.restore();
  drawGun(look);
}

/** Convex hull of a polygon (monotone chain), so walls and the progress line run round the house smoothly. */
export function hull(pts: Point[]): Point[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Point[]) => {
    const h: Point[] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0)
        h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}

/** The house's hull pushed out by `d` cells from its centre, starting at its top point (12 o'clock). */
export function ringAround(look: HouseLook, d: number): Point[] {
  // round the house's paving (which takes in the helicopter's parking square), the same rectangle, `d` out
  void look;
  const out = apronOutline(d);
  const top = out.reduce((best, q, i) => (q.y < out[best].y ? i : best), 0);
  return [...out.slice(top), ...out.slice(0, top)];
}

/** The helicopter's parking square's four corners (the paving reaches round it, Helipad or not). */
export function yardCorners(): Point[] {
  const y = yard();
  const h = YARD_HALF;
  return [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].map(([a, b]) => ({ x: y.x + (y.ux * a - y.uy * b) * h, y: y.y + (y.uy * a + y.ux * b) * h }));
}

/** Corner rounding for the walls and the progress line, in cells. */
export const RING_CORNER = APRON_CORNER + 0.05; // round with the paving's corners
const trace = (pts: Point[], dx = 0, dy = 0): void => {
  ctx.beginPath();
  addFloorPath(ctx, pts, RING_CORNER, dx, dy);
};

/**
 * The wall stays whole and loses height: every hit takes it one step lower (see WALL_PER_LEVEL).
 * The height eases on the always-running clock, so it sinks, never pops; healing raises it again.
 */
const wallState = { game: null as unknown, k: 1, at: 0, built: false };
function wallStanding(): number {
  if (wallState.game !== S)
    Object.assign(wallState, { game: S, k: 1, at: S.clock, built: false });
  // while the wall is being built the build owns its height: hold k, then stand it at full height when done
  const built = building("walls") !== null;
  if (wallState.built && !built) wallState.k = 1;
  wallState.built = built;
  if (built) return ((wallState.at = S.clock), wallState.k);
  const target = S.wallMax ? clamp(S.wall / S.wallMax, 0, 1) : 0;
  const ease = 1 - Math.exp(-Math.min(0.1, S.clock - wallState.at) * 6);
  wallState.at = S.clock;
  wallState.k += (target - wallState.k) * ease;
  return wallState.k;
}

/**
 * Walls round the house, taller and thicker per level, closed over the road (enemies stop at them).
 * A stroked ring swept up from the ground: side colour, then the top in the roof colour; level 3
 * adds battlements while the wall is unhurt.
 */
export function wallShape(look: HouseLook) {
  const now = S.depot.upgrades.walls;
  const f = building("walls");
  const k = wallStanding();
  const fullAt = (l: number) => (l ? 0.05 + 0.045 * shown(l) : 0);
  let lvl = now;
  let rise = fullAt(now) * (S.wallMax ? k : 0);
  let crenel = now >= 3 && k > 0.98 ? 1 : 0;
  if (f !== null) {
    // building: the wall rises to the next level in courses, one after another; battlements last.
    // A torn-down wall rebuilt at its level rises from the ground the same way.
    const rebuild = !!S.depot.job?.rebuild;
    lvl = rebuild ? now : now + 1;
    if (rebuild) rise = 0;
    const courses = 4;
    const n = lvl >= 3 ? courses + 1 : courses;
    let done = 0;
    for (let i = 0; i < courses; i++) done += stage(f, n, i);
    rise += (fullAt(lvl) - rise) * (done / courses);
    crenel = lvl >= 3 ? stage(f, n, courses, backOut) : 0;
  }
  if (!lvl || rise < 0.005) return null;
  return {
    lvl,
    rise,
    crenel,
    ring: ringAround(look, (0.07 + 0.02 * shown(lvl)) / 2), // its inside face on the paving's edge
    width: 0.07 + 0.02 * shown(lvl),
  };
}

/** The wall's shadow, on the shared shadow layer: as long per unit of height as the house's, kept off the house. */
function wallShadow(look: HouseLook): void {
  const w = wallShape(look);
  if (!w) return;
  const full = look.floors.reduce((t, fl) => t + fl.rise, 0);
  const len = Math.min(w.rise * (HEIGHT / full), WALL_GAP - 0.15);
  castRingShadow(
    (c, dx, dy) => addFloorPath(c, w.ring, RING_CORNER, dx, dy),
    w.width,
    len,
  );
}

/**
 * The wall, drawn with the ground (before the shadow layer goes down), so the house's shadow falls
 * across it.
 */
export function drawDepotWalls(): void {
  const look = house();
  const w = wallShape(look);
  if (!w) return;
  const { rise, crenel, ring } = w;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "butt"; // round caps would close the gaps between battlements
  ctx.lineWidth = w.width;
  // the side, swept up, then the top
  ctx.strokeStyle = look.side;
  ctx.beginPath();
  for (let h = 0; h < rise; h += 0.015)
    addFloorPath(ctx, ring, RING_CORNER, 0, -h); // one stroke: the side is opaque
  ctx.stroke();
  ctx.strokeStyle = look.lowRoof;
  trace(ring, 0, -rise);
  ctx.stroke();
  // battlements: raised blocks along the top, only on a full-height wall
  if (crenel > 0.01) {
    const up = 0.05 * crenel;
    ctx.setLineDash([0.09, 0.07]);
    ctx.strokeStyle = look.side;
    ctx.beginPath();
    for (let h = 0; h < up; h += 0.012)
      addFloorPath(ctx, ring, RING_CORNER, 0, -rise - h);
    ctx.stroke();
    ctx.strokeStyle = look.roof;
    trace(ring, 0, -rise - up);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
