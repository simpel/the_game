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
/** The lens both canvases share: the camera's distance to the screen's middle in CSS px, and its tilt. */
export const lens = { d: 1, sin: Math.sin(TILT), cos: Math.cos(TILT) };
/** The flat canvas's box on the ground, in CSS px from the point under the screen's middle. */
export const ground = { left: 0, up: 0, width: 0, height: 0, dpr: 1 };

/** Screen point (px from the middle) → the ground point under it (px from the middle, before the tilt). */
export function unproject(dx: number, dy: number): { u: number; v: number } {
  const v = (dy * lens.d) / (lens.cos * lens.d + dy * lens.sin);
  return { u: (dx * (lens.d - v * lens.sin)) / lens.d, v };
}
/** The way back. */
export function project(u: number, v: number): { dx: number; dy: number } {
  const k = lens.d / (lens.d - v * lens.sin);
  return { dx: u * k, dy: v * lens.cos * k };
}

function resize(): void {
  screen.dpr = Math.min(devicePixelRatio || 1, 3);
  screen.width = innerWidth;
  screen.height = innerHeight;
  const { width: W, height: H } = screen;
  lens.d = Math.max(H, W * 0.6) * 1.7;
  // the ground the screen shows is a trapezoid, widest at the top: the flat canvas covers all of it
  const far = unproject(-W / 2, -H / 2);
  const near = unproject(0, H / 2);
  ground.left = Math.ceil(-far.u);
  ground.up = Math.ceil(-far.v);
  ground.width = ground.left * 2;
  ground.height = ground.up + Math.ceil(near.v);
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
    transform: gl ? `perspective(${lens.d}px) rotateX(${TILT}rad)` : 'none',
  });
}
addEventListener('resize', resize);
resize();
