import { REGION } from "../config/balance";
import type { Point } from "../core/types";
import { objectOutlines, regionObject } from "../world/terrain";
import { ctx } from "./canvas";
import { TERRAIN_COLORS } from "./look";
import { addRoundedPolygon } from "./softShapes";

/** Each object's outline at the corner radius they were built for (it follows the zoom). */
const paths = new WeakMap<object, { radius: number; path: Path2D }>();
function outlinePath(o: object, loops: Point[][], radius: number): Path2D {
  const hit = paths.get(o);
  if (hit?.radius === radius) return hit.path;
  const path = new Path2D();
  for (const loop of loops) addRoundedPolygon(path, loop, radius);
  paths.set(o, { radius, path });
  return path;
}

/** Lakes, mountains and grass in view: one flat shape each. */
export function drawTerrain(v0: Point, v1: Point, radius: number): void {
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
      if (!o) continue;
      ctx.fillStyle = TERRAIN_COLORS[o.kind];
      ctx.fill(outlinePath(o, objectOutlines(o)[0], radius)); // the outermost level holds the others
    }
}
