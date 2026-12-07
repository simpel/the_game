// Body outlines shared by several enemy types (each type's folder picks one or draws its own).
type Ctx = CanvasRenderingContext2D;

export const roundedBody = (w: number, h: number, r: number) => (ctx: Ctx) => {
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, r);
};

export const disc = (r: number) => (ctx: Ctx) => {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
};
