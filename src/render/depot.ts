import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import { clamp } from '../core/util';
import { depotStats } from '../towers/stats';
import { view } from '../ui/view';
import { ctx } from './canvas';

const box = (x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

/** The home base: lives fill it from the bottom; its border fills with kills toward the next goal. */
export function drawDepot(): void {
  const field = depotStats().fieldRange;
  if (field) {
    ctx.beginPath();
    ctx.arc(0, 0, field, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(74,144,184,.06)';
    ctx.fill();
    ctx.setLineDash([0.12, 0.12]);
    ctx.lineDashOffset = -S.time * 0.3;
    ctx.lineWidth = 0.03;
    ctx.strokeStyle = 'rgba(74,144,184,.4)';
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  const hit = S.depotHit;
  ctx.translate(Math.sin(S.time * 60) * 0.06 * hit, 0);
  ctx.scale(1 + 0.08 * hit, 1 + 0.08 * hit);
  const lives = clamp(S.lives / S.maxLives, 0, 1);
  ctx.fillStyle = '#e1dbd2';
  box(-0.4, -0.34, 0.8, 0.8, 0.16);
  ctx.fill();
  ctx.fillStyle = '#cbc6bf';
  box(-0.4, -0.4, 0.8, 0.8, 0.16);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.rect(-0.5, 0.4 - 0.8 * lives, 1, 0.8 * lives + 0.1);
  ctx.clip();
  ctx.fillStyle = PALETTE.ink;
  box(-0.4, -0.4, 0.8, 0.8, 0.16);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = hit > 0.3 ? PALETTE.danger : PALETTE.road;
  box(-0.12, -0.12, 0.24, 0.24, 0.05);
  ctx.fill();
  const job = S.depot.job;
  if (job) {
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = PALETTE.road;
    ctx.beginPath();
    ctx.arc(0, 0, 0.25, -Math.PI / 2, -Math.PI / 2 + (1 - job.left / job.duration) * Math.PI * 2);
    ctx.stroke();
  }

  // goal ring: follows the rounded-square contour from top centre, clockwise
  view.shownGoal += (clamp((S.kills - S.goalFrom) / (S.goal - S.goalFrom), 0, 1) - view.shownGoal) * 0.15;
  const ready = !!S.offer;
  const R = 0.68 + (ready ? 0.04 * Math.sin(S.time * 6) : 0);
  const h = 0.44 + (R - 0.68) * 0.5;
  const cr = 0.2;
  const perimeter = 8 * (h - cr) + 2 * Math.PI * cr;
  const filled = ready ? 1 : view.shownGoal;
  const contour = () => {
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.arcTo(h, -h, h, h, cr);
    ctx.arcTo(h, h, -h, h, cr);
    ctx.arcTo(-h, h, -h, -h, cr);
    ctx.arcTo(-h, -h, h, -h, cr);
    ctx.closePath();
  };
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.08;
  ctx.strokeStyle = PALETTE.roadEdge;
  contour();
  ctx.stroke();
  if (filled > 0) {
    ctx.strokeStyle = ready ? PALETTE.goalReady : PALETTE.goal;
    ctx.setLineDash([filled * perimeter, perimeter + 1]);
    contour();
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
