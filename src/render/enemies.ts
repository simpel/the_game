import { S } from '../core/state';
import type { Enemy, EnemyType } from '../core/types';
import { clamp } from '../core/util';
import { ENEMIES } from '../enemies';
import { TOWERS } from '../towers';
import { ctx } from './canvas';
import { drawn } from './recolor';
import { clipToRoadEnd } from './road';
import { castPathShadow } from './shadows';

/**
 * Each type's body outline as a Path2D, recorded once from its `shape` (which only builds a path), so a frame
 * fills and strokes the cached path instead of rebuilding it for every layer of every enemy.
 */
const bodies = new Map<EnemyType, Path2D>();
function body(type: EnemyType): Path2D {
  let path = bodies.get(type);
  if (path) return path;
  path = new Path2D();
  const p = path;
  const recorder = new Proxy({} as CanvasRenderingContext2D, {
    get: (_, name) => (name === 'beginPath' ? () => {} : (...args: unknown[]) => (p[name as keyof Path2D] as (...a: unknown[]) => void)(...args)),
  });
  ENEMIES[type].shape(recorder);
  bodies.set(type, path);
  return path;
}

const easeBack = (k: number) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/** A low shadow under the body (none underground or before it has come out from under the road). */
export function enemyShadow(e: Enemy): void {
  if (e.tunnel) return;
  // near the road's end it slides out from under it: so does its shadow
  const atEntry = e.dist > S.road.length - 2;
  const def = ENEMIES[e.type];
  const scale = def.size * (0.82 + 0.18 * clamp(e.hp / e.maxHp, 0, 1));
  castPathShadow(e.x, e.y, e.angle + (def.spin?.(e) ?? 0), scale, body(e.type), 0.14 * def.size, atEntry ? clipToRoadEnd : undefined);
}

/**
 * Health is how much of the body is still solid: it erodes from the rear, and the body shrinks a little.
 * The body turns with `e.angle`, which eases round every corner (see enemies/movement.ts).
 */
export function drawEnemy(e: Enemy): void {
  const def = ENEMIES[e.type];
  const health = clamp(e.hp / e.maxHp, 0, 1);
  // pop in, except at the road's end where they slide out from under it instead
  const grow = e.age < 0.3 && !(e.dist > S.road.length - 2 && !e.tunnel) ? easeBack(e.age / 0.3) : 1;
  const scale = def.size * grow * (0.82 + 0.18 * health);
  const wobble = e.flash * 0.12;
  const shape = body(e.type);

  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle + Math.sin(e.age * 40) * wobble + (def.spin?.(e) ?? 0));
  ctx.scale(scale * (1 + wobble), scale * (1 - wobble * 0.6));

  ctx.globalAlpha = 0.22;
  ctx.fillStyle = drawn(def.color);
  ctx.fill(shape);
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0.3 - 0.6 * health, -0.4, 0.6 * health + 0.01, 0.8);
  ctx.clip();
  ctx.fillStyle = drawn(def.color);
  ctx.fill(shape);
  ctx.restore();

  def.decorate?.(ctx, e);
  if (e.flash > 0) {
    ctx.globalAlpha = e.flash * 0.75;
    ctx.fillStyle = '#fff';
    ctx.fill(shape);
    ctx.globalAlpha = 1;
  }
  if (e.slow > 0) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = TOWERS.frost.color;
    ctx.fill(shape);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (e.type !== 'boss') def.drawOver?.(ctx, e); // no ring round a boss
}

