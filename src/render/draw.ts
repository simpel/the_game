// One frame: the flat ground on its canvas (ground → lakes and grass → build spots → tunnels → the house's paving → road →
// ranges → effects), then everything standing on it in 3D (scene.ts). Without WebGL the whole map is drawn flat.
import { CORNER_RADIUS_PX } from "../config/balance";
import { PALETTE } from "../config/palette";
import { S } from "../core/state";
import { ENEMIES } from "../enemies";
import { cam } from "./camera";
import { ctx, gl, ground } from "./canvas";
import { drawDepotGround, drawHitFlash } from "./depot";
import { drawEffects } from "./effects";
import { drawFlat } from "./flat";
import { drawApron } from "./heli";
import { drawBuildSpots, drawRanges } from "./overlays";
import { drawRoad } from "./road";
import { drawScene } from "./scene";
import { drawShock } from "./shock";
import { drawTerrain } from "./terrain";
import { drawTowerFoot } from "./towers";
import { drawTunnels } from "./tunnels";

export function draw(): void {
  if (!gl) return drawFlat();
  drawGround();
  drawScene();
}

function drawGround(): void {
  const { left, up, width, height, dpr } = ground;
  const z = cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (left - cam.x * z), dpr * (up - cam.y * z));

  const v0 = { x: cam.x - left / z, y: cam.y - up / z };
  const v1 = { x: cam.x + left / z, y: cam.y + (height - up) / z };
  const inView = (x: number, y: number, m = 1) =>
    x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  const radius = CORNER_RADIUS_PX / z;

  drawTerrain(v0, v1, radius, false); // the mountains stand: scene.ts
  drawTunnels();
  drawBuildSpots(v0, v1); // after the tunnels: the gate spots sit on them
  drawApron(); // the house's paving, under the road that runs onto it
  drawRoad(radius);
  drawDepotGround();
  drawRanges();
  drawEffects(false);
  drawHitFlash();
  for (const t of S.towers) if (inView(t.x, t.y)) drawTowerFoot(t);
  for (const e of S.enemies)
    if (e.type === "boss" && (e.tunnel || e.dist < S.road.length - 2) && inView(e.x, e.y)) ENEMIES.boss.drawOver?.(ctx, e); // its ring lies on the road
  drawShock();
}
