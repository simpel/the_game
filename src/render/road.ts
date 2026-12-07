import { PALETTE } from '../config/palette';
import { S } from '../core/state';
import { dedupe, widen } from '../geometry/polyline';
import { roadOutline, roadPos } from '../world/road';
import { ctx } from './canvas';
import { addRoundedPolygon } from './softShapes';

const EDGE = 0.82;
const SURFACE = 0.64;
const BORDER = (EDGE - SURFACE) / 2;

/** The road as drawn so far: an edge and a surface polygon, every corner soft. The far end has a border too. */
export function drawRoad(radius: number): void {
  const line = dedupe(roadOutline(S.drawnLength));
  const end = line[line.length - 1];
  const out = roadPos(S.drawnLength).angle + Math.PI; // pointing away from the depot
  const capped = [...line.slice(0, -1), { x: end.x + Math.cos(out) * BORDER, y: end.y + Math.sin(out) * BORDER }];
  for (const [points, width, color] of [[capped, EDGE, PALETTE.roadEdge], [line, SURFACE, PALETTE.road]] as const) {
    const path = new Path2D();
    addRoundedPolygon(path, widen(points, width / 2), radius);
    ctx.fillStyle = color;
    ctx.fill(path);
  }
}

/** Clips drawing to the road side of its far end, so new enemies come out from under the border. */
export function clipToRoadEnd(): void {
  const end = S.road[S.road.length - 1];
  const out = roadPos(S.road.length - 1).angle + Math.PI;
  ctx.translate(end.x, end.y);
  ctx.rotate(out);
  ctx.beginPath();
  ctx.rect(-1e4, -1e4, 1e4, 2e4); // everything behind the end line
  ctx.rotate(-out);
  ctx.translate(-end.x, -end.y);
  ctx.clip();
}
