/**
 * The map's two canvases. `#c` holds everything flat (ground, road, ranges), drawn from straight above and laid down
 * in perspective by CSS; `#s` over it holds everything standing, in WebGL through the same lens (scene.ts).
 * Without WebGL there is only `#c`, unturned, and the flat drawing of the whole map (flat.ts).
 */
export const canvas = document.getElementById('c') as HTMLCanvasElement;
export let ctx = canvas.getContext('2d')!;

const solidCanvas = document.getElementById('s') as HTMLCanvasElement | null;
/** The WebGL context for the standing things, or null where the browser has none. */
export const gl = solidCanvas?.getContext('webgl2', { alpha: true, antialias: true, stencil: false }) ?? null;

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

/** How far the camera leans back from straight overhead. */
const TILT = gl ? (27 * Math.PI) / 180 : 0;
/** The most the angles sway while the map moves (camera.ts): the tilt, and the lean to a side. */
export const SWAY = { tilt: (2 * Math.PI) / 180, side: (2.5 * Math.PI) / 180 };
/**
 * The lens both canvases share: the camera's distance to the screen's middle in CSS px, and its two angles, the
 * tilt (back from overhead) and the side lean (0 at rest).
 */
export interface Lens {
  d: number;
  tilt: number;
  side: number;
}
export const lens: Lens = { d: 1, tilt: TILT, side: 0 };
/** The flat canvas's box on the ground, in CSS px from the point under the screen's middle. */
export const ground = { left: 0, up: 0, width: 0, height: 0, dpr: 1 };

/** Screen point (px from the middle) → the ground point under it (px from the middle, before the tilt). */
export function unproject(dx: number, dy: number, { d, tilt, side } = lens): { u: number; v: number } {
  const [s, c, p, q] = [Math.sin(tilt), Math.cos(tilt), Math.sin(side), Math.cos(side)];
  const a = q * d - dx * p * c;
  const b = dx * s;
  const e = p * s * d - dy * p * c;
  const f = c * d + dy * s;
  const det = a * f - b * e;
  return { u: ((dx * f - b * dy) * d) / det, v: ((a * dy - e * dx) * d) / det };
}
/** The way back. */
export function project(u: number, v: number, { d, tilt, side } = lens): { dx: number; dy: number } {
  const [s, c, p, q] = [Math.sin(tilt), Math.cos(tilt), Math.sin(side), Math.cos(side)];
  const k = d / (d - v * s + u * p * c);
  return { dx: u * q * k, dy: (v * c + u * p * s) * k };
}
/** The lens at rest, for what is laid out before the map has stopped moving. */
export const restLens = (): Lens => ({ d: lens.d, tilt: TILT, side: 0 });

/** Turns the lens off its rest by these angles; the flat canvas follows here, the 3D camera when it draws. */
export function leanLens(tilt: number, side: number): void {
  if (!gl || (lens.tilt === TILT + tilt && lens.side === side)) return;
  lens.tilt = TILT + tilt;
  lens.side = side;
  layGround();
}
function layGround(): void {
  canvas.style.transform = gl ? `perspective(${lens.d}px) rotateX(${lens.tilt}rad) rotateY(${lens.side}rad)` : 'none';
}

function resize(): void {
  screen.dpr = Math.min(devicePixelRatio || 1, 3);
  screen.width = innerWidth;
  screen.height = innerHeight;
  const { width: W, height: H } = screen;
  lens.d = Math.max(H, W * 0.6) * 1.7;
  // the ground the screen shows is a trapezoid, widest at the top: the flat canvas covers all of it, at any sway
  const seen = (gl ? [-1, 1] : [0]).flatMap((t) =>
    (gl ? [-1, 0, 1] : [0]).flatMap((b) =>
      [-1, 1].flatMap((x) =>
        [-1, 1].map((y) => unproject((x * W) / 2, (y * H) / 2, { d: lens.d, tilt: TILT + t * SWAY.tilt, side: b * SWAY.side })),
      ),
    ),
  );
  ground.left = Math.ceil(Math.max(...seen.map((q) => Math.abs(q.u))));
  ground.up = Math.ceil(Math.max(...seen.map((q) => -q.v)));
  ground.width = ground.left * 2;
  ground.height = ground.up + Math.ceil(Math.max(...seen.map((q) => q.v)));
  ground.dpr = gl ? Math.min(screen.dpr * 1.15, 2.6) : screen.dpr; // the near edge is a little magnified
  canvas.width = ground.width * ground.dpr;
  canvas.height = ground.height * ground.dpr;
  Object.assign(canvas.style, {
    inset: 'auto',
    left: `${W / 2 - ground.left}px`,
    top: `${H / 2 - ground.up}px`,
    width: `${ground.width}px`,
    height: `${ground.height}px`,
    transformOrigin: `${ground.left}px ${ground.up}px`,
  });
  layGround();
}
addEventListener('resize', resize);
resize();
