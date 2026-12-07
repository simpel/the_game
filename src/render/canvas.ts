/** The game canvas and its size in CSS pixels. */
export const canvas = document.getElementById('c') as HTMLCanvasElement;
export const ctx = canvas.getContext('2d')!;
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
