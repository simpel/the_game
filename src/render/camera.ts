// Camera: world (cells) ↔ screen (CSS px), through the tilted lens (canvas.ts). cam.z = pixels per cell at the
// screen's middle.
import { FIT_ZOOM_MAX, ZOOM_MAX, ZOOM_OUT_PAD } from "../config/balance";
import { S } from "../core/state";
import type { Point } from "../core/types";
import { clamp } from "../core/util";
import { gl, lens, project, restTilt, screen, SWAY, TILT, toMap, toView, turnLens, unproject, type Lens } from "./canvas";

export interface Cam {
  x: number;
  y: number;
  z: number;
}
export const cam: Cam = { x: 0, y: 0, z: 48 };
let anim: { from: Cam; to: Cam; t: number } | null = null;

const HUD_SPACE = 200; // vertical px kept for HUD and tray

export const toWorld = (sx: number, sy: number): Point => {
  const { u, v } = unproject(sx - screen.width / 2, sy - screen.height / 2);
  return { x: u / cam.z + cam.x, y: v / cam.z + cam.y };
};
export const toScreen = (x: number, y: number): Point => {
  const { dx, dy } = project((x - cam.x) * cam.z, (y - cam.y) * cam.z);
  return { x: dx + screen.width / 2, y: dy + screen.height / 2 };
};

/** Moves the camera so that world point `anchor` lies under screen point (sx, sy). */
export function pinTo(sx: number, sy: number, anchor: Point): void {
  const { u, v } = unproject(sx - screen.width / 2, sy - screen.height / 2);
  cam.x = anchor.x - u / cam.z;
  cam.y = anchor.y - v / cam.z;
}

/** Bounding box of road, towers and tunnels, along the screen's sides with the map turned by `spin`. */
export function mapBounds(spin = 0) {
  let x0 = 0,
    x1 = 0,
    y0 = 0,
    y1 = 0;
  const add = (at: Point) => {
    const p = toView(at.x, at.y, spin);
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  };
  S.road.forEach(add);
  S.towers.forEach(add);
  for (const t of S.tunnels) t.cells.forEach(add);
  return { x0, x1, y0, y1 };
}

/**
 * The zoom at which w × h cells, and `pad` more on each side, fit the screen. The tilt brings the lower edge nearer,
 * so it shows wider than the middle: made room for, or a big map's lower corners would run off the sides.
 */
const zoomToShow = (w: number, h: number, pad: number): number => {
  const wide = screen.width / (w + pad * 2);
  const z = Math.min(wide, (screen.height - HUD_SPACE) / (h + pad * 2));
  return Math.min(z, wide * (1 - (Math.sin(TILT) * z * h) / 2 / lens.d));
};

/** Furthest zoom-out: the whole map plus ZOOM_OUT_PAD cells on each side, no further. */
export function minZoom(): number {
  const b = mapBounds(spin.to);
  return clamp(zoomToShow(b.x1 - b.x0, b.y1 - b.y0, ZOOM_OUT_PAD), 1, ZOOM_MAX);
}

/**
 * How far the camera zooms out by itself (tapping off a tower, a new wave, the road growing): at most this many
 * cells across the screen's shorter side, so a big map isn't shrunk to specks. Pinch, the wheel and the cog's
 * Fit map still go all the way out to the whole map.
 */
const AUTO_SPAN = 26;
const autoMinZoom = (): number =>
  Math.min(screen.width, screen.height - HUD_SPACE) / AUTO_SPAN;

/**
 * Camera for the overview: the whole map if it fits at `autoMinZoom`; otherwise that zoom, centred where the
 * camera is looking (kept inside the map), so zooming out happens in place. `full`: the whole map, however small.
 */
export function fitTarget(full = false): Cam {
  const b = mapBounds(spin.to);
  const on = (x: number, y: number, z: number): Cam => ({ ...toMap(x, y, spin.to), z });
  const whole = clamp(
    zoomToShow(b.x1 - b.x0, b.y1 - b.y0, 2.5),
    minZoom(),
    FIT_ZOOM_MAX,
  );
  const centre = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const limit = autoMinZoom();
  if (full || whole >= limit) return on(centre.x, centre.y, whole);
  // closer in than the whole map: stay over the part of the map the camera is on
  const goal = cameraGoal();
  const at = toView(goal.x, goal.y, spin.to);
  const hw = screen.width / 2 / limit;
  const hh = (screen.height - HUD_SPACE) / 2 / limit;
  const x =
    b.x1 - b.x0 > 2 * hw
      ? clamp(at.x, b.x0 + hw - 2.5, b.x1 - hw + 2.5)
      : centre.x;
  const y =
    b.y1 - b.y0 > 2 * hh
      ? clamp(at.y, b.y0 + hh - 2.5, b.y1 - hh + 2.5)
      : centre.y;
  return on(x, y, limit);
}

export function moveCamera(to: Cam, instant = false): void {
  // already there (within a pixel, and the same zoom): no glide, so what waits on it (the menu) shows at once
  const there =
    Math.hypot(to.x - cam.x, to.y - cam.y) * cam.z < 1 &&
    Math.abs(to.z - cam.z) < cam.z * 0.005;
  if (instant || there) {
    Object.assign(cam, to);
    if (instant) {
      lean.x = lean.y = NaN; // a jump, not a move: no sway
      Object.assign(base, { from: restTilt(), to: restTilt(), t: 1 });
    }
    anim = null;
  } else anim = { from: { ...cam }, to, t: 0 };
}

/** Whether the camera is still gliding somewhere, or turning. */
export const cameraMoving = (): boolean => !!anim || spin.t < 1 || tiltAt() !== restTilt();

/** Where the camera is heading (or is, when it isn't moving). */
export const cameraGoal = (): Cam => anim?.to ?? cam;

/** `instant` (a new map) and `full` (Fit map) also turn the map back the right way up. */
export function fitCamera(instant = false, full = false): void {
  if (instant) Object.assign(spin, { from: 0, to: 0, t: 1 });
  else if (full) Object.assign(spin, { from: Math.atan2(Math.sin(spinAt()), Math.cos(spinAt())), to: 0, t: 0 });
  moveCamera(fitTarget(full), instant);
}
export const stopCamera = (): void => void (anim = null);

/** Zooms by `factor` keeping screen point (sx, sy) fixed. */
export function zoomAt(
  sx: number,
  sy: number,
  z: number,
  anchor: Point = toWorld(sx, sy),
): void {
  cam.z = clamp(z, minZoom(), ZOOM_MAX);
  pinTo(sx, sy, anchor);
}

export function tickCamera(dt: number): void {
  glide(dt);
  turn(dt);
  if (held) pinTo(held.sx, held.sy, held.at);
  sway(dt);
  if (held) pinTo(held.sx, held.sy, held.at); // the sway turns the view round the screen's middle, not the finger
}

/** A finger holding the ground: world point `at` stays under it, set once a frame however often the finger reports. */
let held: { sx: number; sy: number; at: Point } | null = null;
export const hold = (sx: number, sy: number, at: Point): void => void (held = { sx, sy, at });
export const letGo = (): void => void (held = null);

/** How far the player has turned the map (Space and drag), eased when it turns back by itself. */
const spin = { from: 0, to: 0, t: 1 };
const spinAt = (): number => (spin.t >= 1 ? spin.to : spin.from + (spin.to - spin.from) * slowing(spin.t));
/** Turns the map by `angle` round the screen's middle. */
export function spinBy(angle: number): void {
  if (gl) Object.assign(spin, { to: spinAt() + angle, t: 1 }); // the flat map only knows one way up
}
/** The lens at rest, for what is laid out before the map has stopped moving. */
export const restLens = (): Lens => ({ d: lens.d, tilt: restTilt(), side: 0, spin: spin.to });

/** Moved with a finger: only then does the map sway. With a mouse it holds still, or it makes you seasick. */
let byFinger = matchMedia("(pointer: coarse)").matches;
export const movedBy = (pointer: string): void => void (byFinger = pointer === "touch");

/**
 * While a finger moves the map, the camera trails a touch behind: it leans back moving up the map and aside moving across
 * it, more the faster it goes (up to SWAY), and settles as it stops. A spring without overshoot; looks only.
 */
const lean = { x: NaN, y: NaN, vx: 0, vy: 0, tilt: 0, side: 0, dTilt: 0, dSide: 0 };
const STIFF = 9; // how fast it follows, per second
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function sway(dt: number): void {
  if (dt <= 0) return;
  // px a second, evened out: a finger reports in bursts
  const even = 1 - Math.exp(-dt * 14);
  lean.vx += (((cam.x - lean.x) * cam.z) / dt || 0) * even - lean.vx * even;
  lean.vy += (((cam.y - lean.y) * cam.z) / dt || 0) * even - lean.vy * even;
  if (Math.abs(lean.vx) + Math.abs(lean.vy) < 0.5) lean.vx = lean.vy = 0;
  const { x: vx, y: vy } = toView(lean.vx, lean.vy, spinAt());
  lean.x = cam.x;
  lean.y = cam.y;
  const share = (v: number) => (calm.matches || !byFinger ? 0 : Math.tanh(v / 1100));
  const tilt = -share(vy) * SWAY.tilt;
  const side = share(vx) * SWAY.side;
  // in small steps, so it feels the same at any frame rate
  const n = Math.ceil(dt / 0.01);
  const t = dt / n;
  for (let i = 0; i < n; i++) {
    lean.dTilt += (STIFF * STIFF * (tilt - lean.tilt) - 2 * STIFF * lean.dTilt) * t;
    lean.dSide += (STIFF * STIFF * (side - lean.side) - 2 * STIFF * lean.dSide) * t;
    lean.tilt += lean.dTilt * t;
    lean.side += lean.dSide * t;
  }
  // still enough: exactly at rest, so a still map is drawn the same every frame
  if (!vx && !vy && Math.abs(lean.tilt) + Math.abs(lean.side) < 1e-5) lean.tilt = lean.side = lean.dTilt = lean.dSide = 0;
  // looking straight down there is no sway either
  const tilted = tiltAt();
  const some = TILT ? tilted / TILT : 0;
  turnLens(tilted + some * clamp(lean.tilt, -SWAY.tilt, SWAY.tilt), some * clamp(lean.side, -SWAY.side, SWAY.side), spinAt());
}

const GLIDE = 0.7; // seconds
const slowing = (t: number): number => 1 - Math.pow(1 - t, 3);

/** The tilt under the sway: aslant in the overview, straight down in edit mode, turning in step with the zoom. */
const base = { from: TILT, to: TILT, t: 1 };
const tiltAt = (): number => (base.t >= 1 ? base.to : base.from + (base.to - base.from) * slowing(base.t));
function turn(dt: number): void {
  const to = restTilt();
  if (to !== base.to) Object.assign(base, { from: tiltAt(), to, t: 0 });
  base.t = Math.min(1, base.t + dt / GLIDE);
  spin.t = Math.min(1, spin.t + dt / GLIDE);
}

function glide(dt: number): void {
  if (!anim) return;
  anim.t = Math.min(1, anim.t + dt / GLIDE);
  const e = slowing(anim.t);
  const { from: a, to: b } = anim;
  cam.x = a.x + (b.x - a.x) * e;
  cam.y = a.y + (b.y - a.y) * e;
  cam.z = a.z + (b.z - a.z) * e;
  if (anim.t >= 1) anim = null;
}
