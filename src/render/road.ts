import { ROAD_BORDER, ROAD_WIDTH } from "../config/balance";
import type { Point } from "../core/types";
import { S } from "../core/state";
import { dedupe, widen } from "../geometry/polyline";
import { roadOutline, roadPos } from "../world/road";
import { ctx } from "./canvas";
import { PALETTE } from "./look";
import { addRoundedPolygon } from "./softShapes";

/**
 * The road's polygon, rebuilt only when what it depends on changes (the road, how far it is drawn out, the
 * corner radius, which follows the zoom): a long road is hundreds of corners.
 */
const built = {
  road: null as unknown,
  cells: 0,
  drawn: -1,
  radius: -1,
  path: new Path2D(),
};
function roadPath(radius: number): Path2D {
  if (
    built.road === S.road &&
    built.cells === S.road.length &&
    built.drawn === S.drawnLength &&
    built.radius === radius
  )
    return built.path;
  const line = dedupe(roadOutline(S.drawnLength));
  const end = line[line.length - 1];
  const out = roadPos(S.drawnLength).angle + Math.PI; // pointing away from the depot
  const capped = [
    ...line.slice(0, -1),
    { x: end.x + Math.cos(out) * ROAD_BORDER, y: end.y + Math.sin(out) * ROAD_BORDER },
  ];
  const path = new Path2D();
  addRoundedPolygon(path, widen(capped, ROAD_WIDTH / 2), radius);
  Object.assign(built, {
    road: S.road,
    cells: S.road.length,
    drawn: S.drawnLength,
    radius,
    path,
  });
  return path;
}

/** The road as drawn so far: one flat dark band. */
export function drawRoad(radius: number): void {
  ctx.fillStyle = PALETTE.road;
  ctx.fill(roadPath(radius));
}

/** Clips drawing to the road side of its far end, so new enemies (and their shadows) come out from under the border. */
export function clipToRoadEnd(c: CanvasRenderingContext2D = ctx): void {
  const end = S.road[S.road.length - 1];
  const out = roadPos(S.road.length - 1).angle + Math.PI;
  c.translate(end.x, end.y);
  c.rotate(out);
  c.beginPath();
  c.rect(-1e4, -1e4, 1e4, 2e4); // everything behind the end line
  c.rotate(-out);
  c.translate(-end.x, -end.y);
  c.clip();
}
