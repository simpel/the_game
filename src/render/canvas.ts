import type { Point } from '../core/types';
import { view } from '../ui/view';

/**
 * The map's two canvases. `#s` holds the whole map in 3D (WebGL, scene.ts). `#c` under it takes the touches; without
 * WebGL it holds the map too, drawn flat in 2D from straight overhead (flat.ts).
 */
export const canvas = document.getElementById('c') as HTMLCanvasElement;
export let ctx = canvas.getContext('2d')!;

const solidCanvas = document.getElementById('s') as HTMLCanvasElement | null;
/** The WebGL context for the standing things, or null where the browser has none. */
export const gl = solidCanvas?.getContext('webgl2', { alpha: false, antialias: true, stencil: false, powerPreference: 'high-performance' }) ?? null;

/** Runs `draw` with the drawing functions pointed at another context (the tray's icons draw the real towers). */
export function drawInto(other: CanvasRenderingContext2D, draw: () => void): void {
  const main = ctx;
  ctx = other; // a live binding: every module drawing on `ctx` now draws on `other`
  try {
    draw();
  } finally {
    ctx = main;
  }
}
export const screen = { width: 0, height: 0, dpr: 1 };

/** How far the camera leans back from straight overhead in the overview; edit mode looks straight down. */
export const TILT = gl ? (42 * Math.PI) / 180 : 0;
/** The most the angles sway while the map moves (camera.ts): the tilt, and the lean to a side. */
export const SWAY = { tilt: (3 * Math.PI) / 180, side: (4 * Math.PI) / 180 };
/**
 * The map's lens: the camera's distance to the screen's middle in CSS px, and its angles: the tilt (back from
 * overhead), the side lean (0 at rest) and the spin (how far the player has turned the map, round the screen's middle).
 */
export interface Lens {
  d: number;
  tilt: number;
  side: number;
  spin: number;
}
export const lens: Lens = { d: 1, tilt: TILT, side: 0, spin: 0 };

/** Map directions (x, y) → as they lie on screen (right, down) with the map turned by `spin`. */
export const toView = (x: number, y: number, spin: number): Point => {
  const [s, c] = [Math.sin(spin), Math.cos(spin)];
  return { x: x * c + y * s, y: y * c - x * s };
};
/** The way back. */
export const toMap = (x: number, y: number, spin: number): Point => toView(x, y, -spin);

/** The box on the ground that holds all the screen shows, in CSS px from the point under the screen's middle. */
export const ground = { left: 0, up: 0, width: 0, height: 0 };
/** The same ground before the spin: how far down the screen its middle lies, and from there to its corners. */
export const seenBox = { mid: 0, reach: 0 };

/** Screen point (px from the middle) → the ground point under it (px from the middle, before the tilt). */
export function unproject(dx: number, dy: number, { d, tilt, side, spin } = lens): { u: number; v: number } {
  const [s, c, p, q] = [Math.sin(tilt), Math.cos(tilt), Math.sin(side), Math.cos(side)];
  const a = q * d - dx * p * c;
  const b = dx * s;
  const e = p * s * d - dy * p * c;
  const f = c * d + dy * s;
  const det = a * f - b * e;
  const at = toMap(((dx * f - b * dy) * d) / det, ((a * dy - e * dx) * d) / det, spin);
  return { u: at.x, v: at.y };
}
/** The way back. */
export function project(mu: number, mv: number, { d, tilt, side, spin } = lens): { dx: number; dy: number } {
  const { x: u, y: v } = toView(mu, mv, spin);
  const [s, c, p, q] = [Math.sin(tilt), Math.cos(tilt), Math.sin(side), Math.cos(side)];
  const k = d / (d - v * s + u * p * c);
  return { dx: u * q * k, dy: (v * c + u * p * s) * k };
}
/** The tilt the camera rests at, or is heading for. */
export const restTilt = (): number => (view.edit ? 0 : TILT);

/** Turns the lens to these angles. */
export function turnLens(tilt: number, side: number, spin: number): void {
  if (!gl) return;
  lens.tilt = tilt;
  lens.side = side;
  if (lens.spin === spin) return;
  lens.spin = spin;
  boxGround();
}

/** The corners of the ground the screen can show, before the spin. */
let seen: Point[] = [];
function boxGround(): void {
  const turned = seen.map((q) => toMap(q.x, q.y, lens.spin));
  const [xs, ys] = [turned.map((q) => q.x), turned.map((q) => q.y)];
  ground.left = Math.ceil(-Math.min(...xs));
  ground.up = Math.ceil(-Math.min(...ys));
  ground.width = ground.left + Math.ceil(Math.max(...xs));
  ground.height = ground.up + Math.ceil(Math.max(...ys));
}

function resize(): void {
  screen.dpr = Math.min(devicePixelRatio || 1, 3);
  screen.width = innerWidth;
  screen.height = innerHeight;
  const { width: W, height: H } = screen;
  lens.d = Math.max(H, W * 0.6) * 1.7;
  // the ground the screen shows is a trapezoid, widest at the top; at any sway, and straight down in edit mode
  seen = (gl ? [-1, 1] : [0]).flatMap((t) =>
    (gl ? [-1, 0, 1] : [0]).flatMap((b) =>
      [-1, 1].flatMap((x) =>
        [-1, 1].map((y) => unproject((x * W) / 2, (y * H) / 2, { d: lens.d, tilt: TILT + t * SWAY.tilt, side: b * SWAY.side, spin: 0 })),
      ),
    ),
  ).map(({ u, v }) => ({ x: u, y: v }));
  for (const x of [-W / 2, W / 2]) seen.push({ x, y: -H / 2 }, { x, y: H / 2 });
  const [top, bottom] = [Math.min(...seen.map((q) => q.y)), Math.max(...seen.map((q) => q.y))];
  seenBox.mid = (top + bottom) / 2;
  seenBox.reach = Math.hypot(Math.max(...seen.map((q) => Math.abs(q.x))), (bottom - top) / 2);
  boxGround();
  canvas.width = gl ? 1 : W * screen.dpr;
  canvas.height = gl ? 1 : H * screen.dpr;
}
addEventListener('resize', resize);
resize();
