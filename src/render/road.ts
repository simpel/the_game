import { PALETTE } from "../config/palette";
import { ROAD_BORDER, ROAD_SURFACE, ROAD_WIDTH } from "../config/balance";
import type { Point } from "../core/types";
import { S } from "../core/state";
import { dedupe, widen } from "../geometry/polyline";
import { roadOutline, roadPos } from "../world/road";
import { ctx } from "./canvas";
import { addRoundedPolygon } from "./softShapes";

const EDGE = ROAD_WIDTH;
const SURFACE = ROAD_SURFACE;
const BORDER = ROAD_BORDER;

/**
 * Corner radius per vertex of `widen(points, h)`. Every side of the road is an offset of one centre arc, so a
 * turn's outside is wider than its inside by the road's width and the road keeps its width round the bend.
 * The centre arc is `radius` + half the edge, shrunk where the legs are short (its tangent may use 0.45 of each
 * leg), and the same shrunk arc sets both sides, so a double turn keeps its width too.
 */
function roadRadii(
  points: Point[],
  h: number,
  radius: number,
): (i: number) => number {
  const n = points.length;
  const centre = (v: number): number => {
    const a = points[v - 1],
      b = points[v],
      c = points[v + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y),
      l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const cos =
      ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (l1 * l2);
    const tan = Math.sqrt((1 - cos) / (1 + cos)); // tan of half the turn
    return tan < 1e-6
      ? Infinity
      : Math.min(radius + EDGE / 2, (0.45 * Math.min(l1, l2)) / tan);
  };
  return (i) => {
    const v = i < n ? i : 2 * n - 1 - i;
    if (v <= 0 || v >= n - 1) return Math.min(radius, 0.45 * 2 * h); // the end's corners
    const cr = centre(v);
    if (!isFinite(cr)) return radius;
    const cross =
      (points[v].x - points[v - 1].x) * (points[v + 1].y - points[v].y) -
      (points[v].y - points[v - 1].y) * (points[v + 1].x - points[v].x);
    const inside = i < n === cross > 0; // the left side is the inside of a turn with positive cross
    return Math.max(cr + (inside ? -h : h), 0.01);
  };
}

/**
 * The road's two polygons, rebuilt only when what they depend on changes (the road, how far it is drawn out, the
 * corner radius, which follows the zoom): a long road is hundreds of soft corners.
 */
const built = {
  road: null as unknown,
  cells: 0,
  drawn: -1,
  radius: -1,
  paths: [] as Path2D[],
};
function roadPaths(radius: number): Path2D[] {
  if (
    built.road === S.road &&
    built.cells === S.road.length &&
    built.drawn === S.drawnLength &&
    built.radius === radius
  )
    return built.paths;
  const line = dedupe(roadOutline(S.drawnLength));
  const end = line[line.length - 1];
  const out = roadPos(S.drawnLength).angle + Math.PI; // pointing away from the depot
  const capped = [
    ...line.slice(0, -1),
    { x: end.x + Math.cos(out) * BORDER, y: end.y + Math.sin(out) * BORDER },
  ];
  const paths = (
    [
      [capped, EDGE],
      [line, SURFACE],
    ] as const
  ).map(([points, width]) => {
    const path = new Path2D();
    addRoundedPolygon(
      path,
      widen(points, width / 2),
      roadRadii(points, width / 2, radius),
      false,
    );
    return path;
  });
  Object.assign(built, {
    road: S.road,
    cells: S.road.length,
    drawn: S.drawnLength,
    radius,
    paths,
  });
  return paths;
}

/** The road as drawn so far: an edge and a surface polygon, every corner soft. The far end has a border too. */
export function drawRoad(radius: number): void {
  const [edge, surface] = roadPaths(radius);
  ctx.fillStyle = PALETTE.roadEdge;
  ctx.fill(edge);
  ctx.fillStyle = PALETTE.road;
  ctx.fill(surface);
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
