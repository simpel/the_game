// The helicopter's yard and the helicopter (drawn as an abstract flyer, not a helicopter). The yard is no building:
// buying the Helipad paves the ground round the house, out to a parking square a little way off it (inside the
// wall, which goes round the paving too), flat asphalt with a light landing disc where the flyer stands. The first
// time, the landing ring draws itself round and the flyer pops onto it (the paving is always there). It flies HELI_HEIGHT up: drawn that far
// up the screen, bobbing, while its shadow lies apart from it on the ground, down-right along the light — the gap
// is what makes it read as high up.
import { HELI_BUILD_TIME, HELI_HEIGHT } from "../config/balance";
import { PALETTE } from "../config/palette";
import type { Point } from "../core/types";
import { S } from "../core/state";
import { shown } from "../towers/branches";
import { HELI_COLOR, yard } from "../sim/heli";
import { ctx } from "./canvas";
import { backOut, building, easeOut, stage, yardCorners } from "./depot";
import { addFloorPath, house } from "./house";
import { pen } from "./pen";
import { castPathShadow, DIR } from "./shadows";

export const ASPHALT = "#e2dbcf"; // a little lighter than the road's edges
const ASPHALT_SIDE = PALETTE.roadEdge;
export const APRON_RISE = 0.04; // a low kerb: the paving stands this far up
const APRON_MARGIN = 0.55; // paving out past the house's foot: a wide yard round it
const YARD_MARGIN = 0.25; // and past the parking square
export const APRON_CORNER = 0.12;
export const PLATE_HALF = 0.44; // the pad's plate: half its side, its height and corner rounding
export const PLATE_RISE = 0.035;
export const PLATE_CORNER = 0.1;

/** How the yard stands right now: how far round its landing ring is drawn (first build) and the flyer's pop-in. */
export function yardLook() {
  const lvl = S.depot.upgrades.heli;
  const f = building("heli");
  if (!lvl && f === null) return null;
  const first = !lvl;
  const at = (i: number, ease = easeOut) => (first && f !== null ? stage(f, 3, i, ease) : 1);
  return {
    plate: at(0, backOut), // the first time: its plate pops up…
    spread: at(1), // …the ring is painted round…
    heli: at(2, backOut), // …and the flyer pops on
  };
}

/**
 * The paving's outline: a plain rectangle, square to the grid, as a builder would lay it: round the house's foot
 * with a wide margin and round the parking square. Fixed per run (the house and the square never move).
 */
export function apronOutline(extra = 0): Point[] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const take = (q: Point, m: number) => {
    x0 = Math.min(x0, q.x - m);
    y0 = Math.min(y0, q.y - m);
    x1 = Math.max(x1, q.x + m);
    y1 = Math.max(y1, q.y + m);
  };
  for (const q of house().ground.outline) take(q, APRON_MARGIN);
  for (const q of yardCorners()) take(q, YARD_MARGIN);
  x0 -= extra;
  y0 -= extra;
  x1 += extra;
  y1 += extra;
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

/** The house's paving (always) and the landing disc on it (with a Helipad), flat on the ground under the house (its shadow falls across them). */
export function drawApron(): void {
  // the house always stands on its paving; a Helipad stretches it out to the parking square
  const p = yardLook();
  const pts = apronOutline();
  // its kerb, swept up, then the top
  ctx.fillStyle = ASPHALT_SIDE;
  ctx.beginPath();
  for (let t = 0; t <= APRON_RISE; t += 0.01) addFloorPath(ctx, pts, APRON_CORNER, 0, -t);
  ctx.fill();
  ctx.fillStyle = ASPHALT;
  ctx.beginPath();
  addFloorPath(ctx, pts, APRON_CORNER, 0, -APRON_RISE);
  ctx.fill();
  if (!p) return;
  const c = yard();
  // the pad's plate: a low light slab, square to the paving, its edge in the dirt colour
  if (p.plate > 0.01) {
    const half = PLATE_HALF * p.plate;
    const plate = [
      { x: c.x - half, y: c.y - half },
      { x: c.x + half, y: c.y - half },
      { x: c.x + half, y: c.y + half },
      { x: c.x - half, y: c.y + half },
    ];
    ctx.fillStyle = PALETTE.dirt;
    ctx.beginPath();
    for (let t = APRON_RISE; t <= APRON_RISE + PLATE_RISE; t += 0.01) addFloorPath(ctx, plate, PLATE_CORNER * p.plate, 0, -t);
    ctx.fill();
    ctx.fillStyle = PALETTE.tunnelFill;
    ctx.beginPath();
    addFloorPath(ctx, plate, PLATE_CORNER * p.plate, 0, -APRON_RISE - PLATE_RISE);
    ctx.fill();
  }
  drawPadRing();
}

/** The landing spot: a light ring painted on the plate (drawn round the first time). */
export function drawPadRing(): void {
  const p = yardLook();
  if (!p || p.spread <= 0.005) return;
  const c = yard();
  const y = c.y - APRON_RISE - PLATE_RISE;
  const round = (f: number) => ({ from: -Math.PI / 2, sweep: f * Math.PI * 2 });
  pen.ring(c.x, y, 0.32, 0.06, PALETTE.road, 1, round(p.spread));
  // rearming (or a new one being built): the ring fills in amber
  const h = S.heli;
  if (h?.state === "home" && h.rearm > 0) pen.ring(c.x, y, 0.32, 0.06, HELI_COLOR, 1, round(1 - h.rearm / h.rearmMax));
}

/** The flyer's body radius: a round puck like a tower's floor (its outline, for the shadow too). */
export const BODY_R = 0.2;
let shape: Path2D | null = null;
function heliShape(): Path2D {
  if (shape) return shape;
  shape = new Path2D();
  shape.arc(0, 0, BODY_R, 0, Math.PI * 2);
  return shape;
}

/** Where and how the helicopter is drawn: ground point, height above it (bobbing in the air), scale. */
export function heliPose() {
  const h = S.heli;
  const p = yardLook();
  if (!h || !p || h.state === "down") return null;
  const level = S.depot.upgrades.heli;
  let scale = (1 + 0.06 * (shown(Math.max(1, level)) - 1)) * p.heli;
  if (h.state === "home" && h.rearmMax === HELI_BUILD_TIME && h.rearm > 0)
    scale *= backOut(1 - h.rearm / h.rearmMax); // a new one being built after a crash
  if (scale < 0.02) return null;
  const air = h.alt;
  const bob = (Math.sin(S.time * 2.6) * 0.035 + Math.sin(S.time * 4.1) * 0.012) * air;
  const height = (APRON_RISE + PLATE_RISE) * (1 - air) + HELI_HEIGHT * air + bob; // on its plate, or up
  const sway = Math.sin(S.time * 1.7) * 0.02 * air;
  return { h, x: h.x + sway, y: h.y, height, scale };
}

export function helipadShadow(): void {
  const q = heliPose();
  if (!q) return;
  // the shadow lies on the ground, as far down-right as the helicopter is high: apart from it once it flies
  const off = q.height * 1.15;
  castPathShadow(q.x + DIR.x * off, q.y + DIR.y * off, q.h.angle, q.scale, heliShape(), 0.03);
}

/** Darker shade of a #rrggbb colour, for a floor's side. */
const shade = (hex: string, f: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = (k: number) => Math.round(((n >> k) & 255) * f);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

/**
 * The flyer, abstract and in the towers' language: a stack of round floors (one more per Helipad level, up to
 * three), each a little smaller, with a light eye on top turned the way it faces. In the air a pale ring of
 * lift glows round it and breathes; over everything on the ground, since it flies.
 */
export function drawHeli(): void {
  const q = heliPose();
  if (!q) return;
  const { h, scale } = q;
  const floors = Math.min(3, Math.max(1, S.depot.upgrades.heli));
  const FLOOR = 0.06;
  const x = q.x - Math.cos(h.angle) * 0.03 * h.kick;
  let y = q.y - q.height - Math.sin(h.angle) * 0.03 * h.kick;
  // the lift: a pale ring round its foot that swells and fades, only while it flies
  const lift = Math.min(1, h.alt * 1.5);
  if (lift > 0.01) {
    const breathe = 0.5 + 0.5 * Math.sin(S.time * 5);
    ctx.globalAlpha = 0.5 * lift * (1 - 0.5 * breathe);
    ctx.strokeStyle = HELI_COLOR;
    ctx.lineWidth = 0.05 * scale;
    ctx.beginPath();
    ctx.arc(x, y + 0.02, (BODY_R + 0.07 + 0.05 * breathe) * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  let r = BODY_R * scale;
  const side = shade(HELI_COLOR, 0.78);
  for (let f = 0; f < floors; f++) {
    const rf = BODY_R * scale * (1 - 0.13 * f);
    ctx.fillStyle = side;
    ctx.beginPath();
    for (let t = 0; t <= FLOOR * scale; t += 0.015) {
      ctx.moveTo(x + rf, y - t);
      ctx.arc(x, y - t, rf, 0, Math.PI * 2);
    }
    ctx.fill();
    y -= FLOOR * scale;
    ctx.fillStyle = HELI_COLOR;
    ctx.beginPath();
    ctx.arc(x, y, rf, 0, Math.PI * 2);
    ctx.fill();
    r = rf;
  }
  // the eye, toward where it faces; a flash when it fires
  const ca = Math.cos(h.angle);
  const sa = Math.sin(h.angle);
  ctx.fillStyle = PALETTE.road;
  ctx.beginPath();
  ctx.arc(x + ca * r * 0.42, y + sa * r * 0.42, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  if (h.kick > 0.55) {
    ctx.globalAlpha = h.kick;
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath();
    ctx.arc(x + ca * (r + 0.08), y + sa * (r + 0.08), 0.06 * h.kick, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
