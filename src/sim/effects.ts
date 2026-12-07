import { S } from '../core/state';

/** Small hit flash. */
export function spark(x: number, y: number, color: string): void {
  S.effects.push({ kind: 'pop', x, y, color, t: 0, life: 0.18 });
}

export function ring(x: number, y: number, r0: number, r1: number, color: string, life: number, delay = 0): void {
  S.effects.push({ kind: 'ring', x, y, r0, r1, color, t: -delay, life });
}

/** Debris flying out from (x, y). */
export function shards(x: number, y: number, color: string, count: number, size: number): void {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 1.2 + Math.random() * 1.6;
    S.effects.push({
      kind: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, color,
      size: 0.05 + Math.random() * 0.05 * size, t: 0, life: 0.45 + Math.random() * 0.25,
    });
  }
}

/** Ages effects; shards drift and slow down. Runs even while the game is frozen. */
export function tickEffects(dt: number): void {
  for (const f of S.effects) {
    f.t += dt;
    if (f.kind === 'shard') {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 0.9;
      f.vy *= 0.9;
      f.rot += dt * 8;
    }
  }
  S.effects = S.effects.filter((f) => f.t < f.life);
}
