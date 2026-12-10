import { SONIC_TIME } from "../config/balance";
import { PALETTE } from "../config/palette";
import { S } from "../core/state";
import { shockRadius } from "../sim/sonic";
import { ctx } from "./canvas";

/**
 * The sonic bomb's shockwave: a wide soft band rolling out from the house with two thinner echoes behind it,
 * fading as it reaches the map's edge. Drawn last, over everything, on the game clock.
 */
export function drawShock(): void {
  const w = S.shock;
  if (!w) return;
  const fade = 1 - Math.min(1, w.t / (SONIC_TIME + 0.5));
  ctx.save();
  ctx.strokeStyle = PALETTE.ink;
  for (const [lag, width, alpha] of [
    [0, 1.4, 0.22],
    [0.12, 0.5, 0.16],
    [0.24, 0.25, 0.12],
  ] as const) {
    const r = shockRadius({ t: Math.max(0, w.t - lag), reach: w.reach });
    if (r <= 0.1) continue;
    ctx.globalAlpha = alpha * fade;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
