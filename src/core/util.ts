import type { Point } from './types';
import { hypot } from './dmath';

/** Map key for a grid cell. */
export const key = (x: number, y: number): string => x + ',' + y;
export function parseKey(k: string): Point {
  const i = k.indexOf(',');
  return { x: +k.slice(0, i), y: +k.slice(i + 1) };
}

export const NEIGHBOURS_4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const distance = (a: Point, b: Point): number => hypot(a.x - b.x, a.y - b.y);
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const TAU = Math.PI * 2;
