import { TERRAIN_COLORS } from '../config/palette';
import { REGION } from '../config/tuning';
import type { Point } from '../core/types';
import { objectOutlines, regionObject } from '../world/terrain';
import { ctx } from './canvas';
import { addRoundedPolygon } from './softShapes';

/** Lakes, mountains and grass in view: one soft-cornered fill per level, levels nested inside each other. */
export function drawTerrain(v0: Point, v1: Point, radius: number): void {
  for (let rx = Math.floor(v0.x / REGION) - 1; rx <= Math.floor(v1.x / REGION) + 1; rx++)
    for (let ry = Math.floor(v0.y / REGION) - 1; ry <= Math.floor(v1.y / REGION) + 1; ry++) {
      const o = regionObject(rx, ry);
      if (!o) continue;
      objectOutlines(o).forEach((loops, level) => {
        const path = new Path2D();
        for (const loop of loops) addRoundedPolygon(path, loop, radius);
        ctx.fillStyle = TERRAIN_COLORS[o.kind][level];
        ctx.fill(path);
      });
    }
}
