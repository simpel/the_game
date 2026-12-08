/** The game canvas and its size in CSS pixels. */
export const canvas = document.getElementById('c') as HTMLCanvasElement;
export let ctx = canvas.getContext('2d')!;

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

function resize(): void {
  screen.dpr = Math.min(devicePixelRatio || 1, 3);
  screen.width = innerWidth;
  screen.height = innerHeight;
  canvas.width = screen.width * screen.dpr;
  canvas.height = screen.height * screen.dpr;
}
addEventListener('resize', resize);
resize();
