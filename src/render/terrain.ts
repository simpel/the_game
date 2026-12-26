import { TERRAIN_COLORS } from "../config/palette";
import { REGION } from "../config/balance";
import type { Point } from "../core/types";
import { objectOutlines, regionObject } from "../world/terrain";
import { ctx } from "./canvas";
import { addRoundedPolygon } from "./softShapes";

/** Each object's level paths at the corner radius they were built for (it follows the zoom). */
const paths = new WeakMap<object, { radius: number; levels: Path2D[] }>();
function levelPaths(
  o: object,
  outlines: Point[][][],
  radius: number,
): Path2D[] {
  const hit = paths.get(o);
  if (hit?.radius === radius) return hit.levels;
  const levels = outlines.map((loops) => {
    const path = new Path2D();
    for (const loop of loops) addRoundedPolygon(path, loop, radius);
    return path;
  });
  paths.set(o, { radius, levels });
  return levels;
}

/** Lakes, mountains (unless they stand in 3D) and grass in view: one soft-cornered fill per level, levels nested inside each other. */
export function drawTerrain(v0: Point, v1: Point, radius: number, mountains = true): void {
  for (
    let rx = Math.floor(v0.x / REGION) - 1;
    rx <= Math.floor(v1.x / REGION) + 1;
    rx++
  )
    for (
      let ry = Math.floor(v0.y / REGION) - 1;
      ry <= Math.floor(v1.y / REGION) + 1;
      ry++
    ) {
      const o = regionObject(rx, ry);
      if (!o || (o.kind === "mtn" && !mountains)) continue;
      levelPaths(o, objectOutlines(o), radius).forEach((path, level) => {
        ctx.fillStyle = TERRAIN_COLORS[o.kind][level];
        ctx.fill(path);
      });
    }
}
