// The whole map drawn flat, for the shared picture (shareCard.ts) and browsers without WebGL.
// Back to front: ground → terrain → build spots → tunnels → the house's paving → road → depot ground → long shadows
// → ranges → shots and effects → enemies → depot and helipad → towers → the helicopter. Shots start under their tower and land under their target.
import { CORNER_RADIUS_PX } from "../config/balance";
import { PALETTE } from "../config/palette";
import { S } from "../core/state";
import { cam } from "./camera";
import { ctx, screen } from "./canvas";
import {
  depotShadow,
  drawDepot,
  drawDepotGround,
  drawDepotWalls,
} from "./depot";
import { drawEffects, drawShots, missileShadows } from "./effects";
import { drawEnemy, enemyShadow } from "./enemies";
import { drawBuildSpots, drawRanges } from "./overlays";
import { clipToRoadEnd, drawRoad } from "./road";
import { beginShadows, endShadows } from "./shadows";
import { drawTerrain } from "./terrain";
import { drawTower, towerShadow } from "./towers";
import { drawShock } from "./shock";
import { drawApron, drawHeli, helipadShadow } from "./heli";
import { drawTunnels } from "./tunnels";

export function drawFlat(): void {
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

  const v0 = { x: cam.x - W / 2 / z, y: cam.y - H / 2 / z };
  const v1 = { x: cam.x + W / 2 / z, y: cam.y + H / 2 / z };
  const inView = (x: number, y: number, m = 1) =>
    x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  const radius = CORNER_RADIUS_PX / z;

  drawTerrain(v0, v1, radius);
  drawTunnels();
  drawBuildSpots(v0, v1); // after the tunnels: the gate spots sit on them
  drawApron(); // the house's paving, under the road that runs onto it
  drawRoad(radius);
  drawDepotGround();
  drawDepotWalls(); // low enough to sit under the shadow layer: the house's shadow falls across it

  // long shadows, over the ground and road, under everything standing
  beginShadows();
  depotShadow();
  helipadShadow();
  missileShadows();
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

  for (const t of S.towers) if (inView(t.x, t.y)) drawTower(t);
  drawHeli(); // it flies: over everything standing
  drawShock(); // the sonic bomb's wave rolls over everything
}
