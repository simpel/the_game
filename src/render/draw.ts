// One frame, back to front: ground → terrain → build spots → tunnels → road → depot ground → long shadows
// → ranges → shots and effects → enemies → depot → towers. Shots start under their tower and land under their target.
import { CORNER_RADIUS_PX } from "../config/balance";
import { PALETTE } from "../config/palette";
import { S } from "../core/state";
import { view } from "../ui/view";
import { cam, toWorld } from "./camera";
import { ctx, screen } from "./canvas";
import {
  depotShadow,
  drawDepot,
  drawDepotGround,
  drawDepotWalls,
} from "./depot";
import { drawEffects, drawShots } from "./effects";
import { drawEnemy, enemyShadow } from "./enemies";
import { drawBuildSpots, drawRanges } from "./overlays";
import { clipToRoadEnd, drawRoad } from "./road";
import { beginShadows, endShadows } from "./shadows";
import { drawTerrain } from "./terrain";
import { drawTower, towerShadow } from "./towers";
import { drawShock } from "./shock";
import { drawTunnels } from "./tunnels";

export function draw(): void {
  const { width: W, height: H, dpr } = screen;
  const z = cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(
    dpr * z,
    0,
    0,
    dpr * z,
    dpr * (W / 2 - cam.x * z),
    dpr * (H / 2 - cam.y * z),
  );

  const v0 = toWorld(0, 0);
  const v1 = toWorld(W, H);
  const inView = (x: number, y: number, m = 1) =>
    x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  const radius = CORNER_RADIUS_PX / z;

  drawTerrain(v0, v1, radius);
  drawTunnels();
  drawBuildSpots(v0, v1); // after the tunnels: a dragged gate's spots sit on them
  drawRoad(radius);
  drawDepotGround();
  drawDepotWalls(); // low enough to sit under the shadow layer: the house's shadow falls across it

  // long shadows, over the ground and road, under everything standing
  beginShadows();
  depotShadow();
  for (const t of S.towers) if (inView(t.x, t.y, 2)) towerShadow(t);
  for (const e of S.enemies) if (inView(e.x, e.y)) enemyShadow(e);
  endShadows();

  drawRanges();
  drawEffects();
  const entry = S.road.length - 2; // enemies this close to the end may still be partly under it
  for (const e of S.enemies) {
    if (!inView(e.x, e.y)) continue;
    if (e.tunnel || e.dist < entry) {
      drawEnemy(e);
      continue;
    }
    ctx.save();
    clipToRoadEnd();
    drawEnemy(e);
    ctx.restore();
  }
  drawDepot();
  drawShots(); // over the house, so the roof gun's shots show from its barrel

  const drag = view.drag?.moving ? view.drag : null;
  for (const t of S.towers) if (inView(t.x, t.y)) drawTower(t);
  if (drag) {
    ctx.globalAlpha = drag.cell ? 0.85 : 0.4;
    const at = drag.cell ?? drag.world;
    drawTower({
      type: drag.type,
      x: at.x,
      y: at.y,
      level: 1,
      kick: 0,
      angle: -Math.PI / 2,
      born: -9,
    });
    ctx.globalAlpha = 1;
  }
  drawShock(); // the sonic bomb's wave rolls over everything
}
