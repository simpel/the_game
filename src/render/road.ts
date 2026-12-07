import { PALETTE } from '../config/palette';
import { ROAD_BORDER, ROAD_SURFACE, ROAD_WIDTH } from '../config/tuning';
import { S } from '../core/state';
import { dedupe, widen } from '../geometry/polyline';
import { roadOutline, roadPos } from '../world/road';
import { ctx } from './canvas';
import { addRoundedPolygon } from './softShapes';

const EDGE = ROAD_WIDTH;
const SURFACE = ROAD_SURFACE;
const BORDER = ROAD_BORDER;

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
