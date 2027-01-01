// Everything standing on the map, in 3D: mountains, the house and its wall, towers, gates, enemies, shots and the
// helicopter. Same shapes, colours and motion as the flat drawing; light from the top left, shadows down-right.
// It only reads the game's state. A height here is worth about twice the flat drawing's rise (`TALL`): seen from this
// angle (`TILT`), a side shows about two thirds of its height.
import * as THREE from 'three';
import { DEPOT_RADIUS, REGION } from '../config/balance';
import { PALETTE, TERRAIN_COLORS } from '../config/palette';
import { S } from '../core/state';
import type { Bullet, Enemy, EnemyType, Point } from '../core/types';
import { clamp } from '../core/util';
import { ENEMIES } from '../enemies';
import { HELI_COLOR } from '../sim/heli';
import { TOWERS } from '../towers';
import { shown } from '../towers/branches';
import { gatePosts, GATE_SPAN, gunMount } from '../towers/gate';
import { objectOutlines, regionObject } from '../world/terrain';
import { gunTop, GUN_FLOOR } from '../world/house';
import { roadPos } from '../world/road';
import { cam } from './camera';
import { gl, ground, lens, screen, seenBox, toMap } from './canvas';
import { boltPoints } from './effects';
import { backOut, building, easeOut, GUN_SHRINK, gunRadius, ringAround, RING_CORNER, stage, standing, wallShape } from './depot';
import * as gates from './gate';
import { Ground, SHADOW_LAYER } from './ground';
import { BODY_R, heliPose } from './heli';
import { addFloorPath, front, house } from './house';
import { SHADOW_COLOR } from './shadows';
import { drawn } from './recolor';
import { addRoundedPolygon } from './softShapes';
import { block, Blocks, matte, traced, turned } from './solids';
import { bodyRadius, FLOOR_SHRINK, floorGrowth, popIn, shapePoints, type TowerLook } from './towers';

const TALL = 2;
/** Shadow length per height, and how dark a side is next to its top. */
const SHADOW = 1.35;
const SIDE = 0.58; // in linear light: ×0.78 on screen, the flat drawing's side shade
/** How much of the sun a shadow takes on the things themselves: little, so every floor's top still stands out. */
const ON_THINGS = 0.4;

interface World {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  floor: THREE.Mesh;
  ground: Ground;
  blocks: Blocks;
  /** Enemies coming out from under the road's far end: cut off at its line. */
  entering: Blocks;
  end: THREE.Plane;
  /** Enemies running into the house: cut off at its front, so they never show through a house torn low. */
  arriving: Blocks;
  door: THREE.Plane[];
}

/**
 * A picture taken from any side (the image studio, studio/), instead of the game's own view: looking at map point (x, y)
 * from `rise` degrees above the ground, turned `turn` degrees round it, through a lens `lens` degrees wide. `span`: how
 * many cells the picture's shorter side shows there.
 */
export interface Shot {
  x: number;
  y: number;
  rise: number;
  turn: number;
  lens: number;
  span: number;
  /** The whole picture, in pixels, and the part of it to draw now (all of it if not given). */
  width: number;
  height: number;
  tile?: { x: number; y: number; w: number; h: number };
  /** How far from (x, y) things stand, in cells: what the shadows must cover. */
  reach: number;
  house: boolean;
}

const RAD = Math.PI / 180;
/** Points `camera` as the shot says. */
export function aimShot(camera: THREE.PerspectiveCamera, s: Shot): void {
  const [se, ce, st, ct] = [Math.sin(s.rise * RAD), Math.cos(s.rise * RAD), Math.sin(s.turn * RAD), Math.cos(s.turn * RAD)];
  const half = Math.tan((s.lens * RAD) / 2);
  const far = s.span / 2 / half;
  camera.fov = (2 * Math.atan(half * Math.max(1, s.height / s.width))) / RAD;
  camera.aspect = s.width / s.height;
  camera.near = far * 0.05;
  camera.far = far + 300;
  camera.position.set(s.x + st * ce * far, se * far, s.y + ct * ce * far);
  camera.up.set(-st * se, ce, -ct * se);
  camera.lookAt(s.x, 0, s.y);
  const t = s.tile;
  if (t) camera.setViewOffset(s.width, s.height, t.x, t.y, t.w, t.h);
  else camera.clearViewOffset(); // both work out the projection
  camera.updateMatrixWorld();
}

let world: World | null = null;
/** three.js turns its shadow blur per screen pixel: grain that crawls along the edges as the map moves. Held still instead. */
const GRAIN = 'interleavedGradientNoise( gl_FragCoord.xy ) * PI2';
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll(GRAIN, '0.6');
function build(): World {
  const renderer = new THREE.WebGLRenderer({ canvas: gl!.canvas as HTMLCanvasElement, context: gl!, alpha: false, antialias: true });
  renderer.setClearColor(PALETTE.ground, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  // a top facing up gets its exact colour, a side out of the sun SIDE of it
  const drop = 1 / SHADOW;
  const facing = drop / Math.hypot(1, drop);
  const sun = new THREE.DirectionalLight(0xffffff, (Math.PI * (1 - SIDE)) / facing);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.015;
  sun.shadow.intensity = ON_THINGS;
  sun.shadow.radius = 1.6;
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI * SIDE), sun, sun.target);
  const shade = new THREE.ShadowMaterial({ color: SHADOW_COLOR, opacity: 0.17 / ON_THINGS, depthWrite: false });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade);
  floor.receiveShadow = true;
  floor.renderOrder = SHADOW_LAYER;
  scene.add(floor);
  const end = new THREE.Plane();
  const cut = matte(PALETTE.road);
  Object.assign(cut, { clippingPlanes: [end], clipShadows: true, side: THREE.DoubleSide });
  const door = [new THREE.Plane(), new THREE.Plane()];
  const inside = matte(PALETTE.road);
  // only what is behind both planes is in the house
  Object.assign(inside, { clippingPlanes: door, clipIntersection: true, clipShadows: true, side: THREE.DoubleSide });
  return {
    renderer,
    scene,
    camera: new THREE.PerspectiveCamera(),
    sun,
    floor,
    ground: new Ground(scene),
    blocks: new Blocks(scene, matte(PALETTE.road)),
    entering: new Blocks(scene, cut),
    end,
    arriving: new Blocks(scene, inside),
    door,
  };
}

const colors = new Map<string, THREE.Color>();
const color = (rules: string): THREE.Color => {
  const hex = drawn(rules);
  let c = colors.get(hex);
  if (!c) colors.set(hex, (c = new THREE.Color(hex)));
  return c;
};
const mixed = new THREE.Color();
/** `a` with `k` of `b` over it, as the canvas would lay a translucent layer. */
const over = (a: THREE.Color, b: string, k: number): THREE.Color => {
  const srgb = THREE.SRGBColorSpace;
  const [p, q] = [a.getRGB({ r: 0, g: 0, b: 0 }, srgb), color(b).getRGB({ r: 0, g: 0, b: 0 }, srgb)];
  return mixed.setRGB(p.r + (q.r - p.r) * k, p.g + (q.g - p.g) * k, p.b + (q.b - p.b) * k, srgb);
};

/** A round puck one cell in radius and one high, for everything round. */
const puck = () => block(traced((c) => c.arc(0, 0, 1, 0, Math.PI * 2)), 1, 0.1);
/** A soft unit slab, for plates and barrels. */
const slab = () => block(traced((c) => c.roundRect(-0.5, -0.5, 1, 1, 0.16)), 1, 0.08);
const ball = () => new THREE.SphereGeometry(1, 20, 14).toNonIndexed();

let W: World;
const disc = (x: number, y: number, up: number, r: number, h: number, c: THREE.Color): void => {
  if (r > 0.004 && h > 0.002) W.blocks.add('puck', puck, { x, y, up, sx: r, sh: h }, c);
};

export function drawScene(pic?: Shot): void {
  W = world ??= build();
  if (pic) aimPicture(pic);
  else aim();
  W.blocks.begin();
  W.entering.begin();
  W.arriving.begin();
  const z = pic ? Math.min(pic.width, pic.height) / pic.span : cam.z;
  const v0 = pic ? { x: pic.x - PICTURE, y: pic.y - PICTURE } : { x: cam.x - ground.left / z, y: cam.y - ground.up / z };
  const v1 = pic ? { x: pic.x + PICTURE, y: pic.y + PICTURE } : { x: cam.x + (ground.width - ground.left) / z, y: cam.y + (ground.height - ground.up) / z };
  const inView = (x: number, y: number, m = 2) => x > v0.x - m && x < v1.x + m && y > v0.y - m && y < v1.y + m;
  const withHouse = pic?.house ?? true;
  W.ground.draw(v0, v1, 1 / z, withHouse);
  mountains(v0, v1);
  if (withHouse && inView(0, 0, 4)) {
    depot();
    wall();
    gun();
    front(house()).forEach((f, i) => {
      W.door[i].normal.set(f.nx, 0, f.ny);
      W.door[i].constant = -(f.x * f.nx + f.y * f.ny);
    });
  }
  for (const t of S.towers) if (inView(t.x, t.y)) (t.type === 'gate' ? gate : tower)(t);
  for (const e of S.enemies) if (inView(e.x, e.y)) enemy(e, withHouse);
  for (const b of S.bullets) shot(b);
  effects();
  heli();
  W.blocks.end();
  W.entering.end();
  W.arriving.end();
  W.renderer.render(W.scene, W.camera);
}

/** The camera and the sun over what the screen shows, through the lens (canvas.ts). */
const size = { w: 0, h: 0, dpr: 0 };
const [sunward, across, along] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
function aim(): void {
  const { width: w, height: h } = screen;
  const dpr = Math.min(screen.dpr, 2);
  if (size.w !== w || size.h !== h || size.dpr !== dpr) {
    Object.assign(size, { w, h, dpr });
    W.renderer.setPixelRatio(dpr);
    W.renderer.setSize(w, h, false);
  }
  const { camera, floor } = W;
  const far = lens.d / cam.z;
  camera.fov = (2 * Math.atan(h / 2 / lens.d) * 180) / Math.PI;
  camera.aspect = w / h;
  camera.near = far * 0.2;
  camera.far = far * 3;
  const [st, ct, ss, cs] = [Math.sin(lens.tilt), Math.cos(lens.tilt), Math.sin(lens.side), Math.cos(lens.side)];
  const from = toMap(-far * ss * ct, far * st, lens.spin);
  const up = toMap(-ss * st, -ct, lens.spin);
  camera.position.set(cam.x + from.x, far * cs * ct, cam.y + from.y);
  camera.up.set(up.x, cs * st, up.y);
  camera.lookAt(cam.x, 0, cam.y);
  camera.updateProjectionMatrix();

  // the shadow map covers the ground in view
  const mid = toMap(0, seenBox.mid / cam.z, lens.spin);
  light(cam.x + mid.x, cam.y + mid.y, Math.ceil(seenBox.reach / cam.z + 1.5));
  floor.position.set(cam.x + (ground.width / 2 - ground.left) / cam.z, 0, cam.y + (ground.height / 2 - ground.up) / cam.z);
  floor.scale.set((ground.width / cam.z) * 1.1, 1, (ground.height / cam.z) * 1.1);
}

/** How far round the point looked at a picture draws the land, in cells. */
const PICTURE = 60;
/** The same for a picture: its own size and camera, and a finer shadow map. */
function aimPicture(s: Shot): void {
  const { renderer, camera, sun, floor } = W;
  const [w, h] = s.tile ? [s.tile.w, s.tile.h] : [s.width, s.height];
  if (size.w !== w || size.h !== h || size.dpr !== 1) {
    Object.assign(size, { w, h, dpr: 1 });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
  }
  if (sun.shadow.mapSize.x !== 4096) {
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  aimShot(camera, s);
  light(s.x, s.y, s.reach);
  floor.position.set(s.x, 0, s.y);
  floor.scale.set(s.reach * 2, 1, s.reach * 2);
}

/** The sun over (x, y), its shadows `reach` cells out, moved in whole texels so still shadows don't shimmer. */
function light(x: number, y: number, reach: number): void {
  const { sun } = W;
  const texel = (2 * reach) / sun.shadow.mapSize.x;
  const high = 20;
  const to = sunward.set(-SHADOW * Math.SQRT1_2, 1, -SHADOW * Math.SQRT1_2).normalize();
  across.set(0, 1, 0).cross(to).normalize(); // the map's own axes, as the light sees them
  along.copy(to).cross(across);
  const at = sun.target.position.set(x, 0, y);
  const off = (axis: THREE.Vector3) => Math.round(at.dot(axis) / texel) * texel - at.dot(axis);
  const [da, db] = [off(across), off(along)];
  at.addScaledVector(across, da).addScaledVector(along, db);
  sun.position.copy(at).addScaledVector(to, high * Math.hypot(1, SHADOW));
  const box = sun.shadow.camera;
  if (box.right !== reach) {
    Object.assign(box, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 30 + reach * 2 });
    box.updateProjectionMatrix();
  }
}

/** Mountains step up level by level. */
const STEP_UP = 0.42;
function mountains(v0: Point, v1: Point): void {
  for (let rx = Math.floor(v0.x / REGION) - 1; rx <= Math.floor(v1.x / REGION) + 1; rx++)
    for (let ry = Math.floor(v0.y / REGION) - 1; ry <= Math.floor(v1.y / REGION) + 1; ry++) {
      const o = regionObject(rx, ry);
      if (o?.kind !== 'mtn') continue;
      objectOutlines(o).forEach(([loop], i) => {
        if (loop.length < 3) return;
        const make = () => block(traced((c) => addRoundedPolygon(c, loop, 0.45)), STEP_UP, 0.05);
        W.blocks.add(loop, make, { x: 0, y: 0, up: i * STEP_UP }, color(TERRAIN_COLORS.mtn[i]));
      });
    }
}

const depotShake = (): number => Math.sin(S.time * 60) * 0.06 * S.depotHit;

/** The house: its floors stacked, each sunk to how much of it stands. */
function depot(): void {
  const look = house();
  const k = standing();
  let up = 0;
  look.floors.forEach((f, i) => {
    if (k[i] < 0.02) return;
    const h = f.rise * TALL;
    const make = () => block(traced((c) => addFloorPath(c, f.outline, look.corner)), h, 0.025);
    W.blocks.add(f.outline, make, { x: depotShake(), y: 0, up, sh: k[i] }, color(look.roofs[i]));
    up += h * k[i];
  });
}

/** The wall round the house, and its battlements. */
function wall(): void {
  const look = house();
  const w = wallShape(look);
  if (!w) return;
  const half = w.width / 2;
  const mid = (0.07 + 0.02 * shown(w.lvl)) / 2;
  const line = (d: number) => traced((c) => addFloorPath(c, ringAround(look, mid + d), RING_CORNER + d));
  const make = () => block(line(half), 1, 0.02, 0, line(-half));
  W.blocks.add(`wall${S.seed}/${w.lvl}`, make, { x: 0, y: 0, sh: w.rise * TALL }, color(look.lowRoof));
  if (w.crenel <= 0.01) return;
  // a block every so often along the ring
  const pts = line(0);
  const every = 0.17;
  let next = 0;
  let gone = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    for (; next < gone + l; next += every) {
      const t = (next - gone) / l;
      W.blocks.add('slab', slab, {
        x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, up: w.rise * TALL - 0.01, angle: Math.atan2(b.y - a.y, b.x - a.x),
        sx: 0.1, sy: w.width, sh: 0.1 * w.crenel,
      }, color(look.roof));
    }
    gone += l;
  }
}

const roofUp = (): number => house().ground.rise * TALL * standing()[0];

/** The missile launcher on the house's roof: a pad, a dark stack, a light rack turned to its target. */
function gun(): void {
  const d = S.depot;
  const f = building('guard');
  const lvl = d.upgrades.guard;
  if (!lvl && f === null) return;
  const look = house();
  const next = shown(f === null ? lvl : lvl + 1);
  const first = !lvl;
  const part = (i: number, ease = easeOut) => (first && f !== null ? stage(f, 3, i, ease) : 1);
  const pad = part(0);
  const grow = f === null ? 1 : first ? part(1) : easeOut(f); // the newest floor's height
  const eye = part(2, backOut);
  const from = gunRadius(first ? 1 : lvl);
  const r0 = first ? from : from + (gunRadius(next) - from) * (f === null ? 1 : easeOut(f));
  const x0 = look.gun.x + depotShake();
  let up = roofUp();
  if (pad > 0.01) {
    const w = (gunRadius(3) + 0.05) * 2 * (0.6 + 0.4 * pad);
    W.blocks.add('slab', slab, { x: x0, y: look.gun.y, up, sx: w, sh: 0.03 * pad }, color(PALETTE.road));
    up += 0.03 * pad;
  }
  if (first && grow < 0.01) return;
  const ca = Math.cos(d.angle);
  const sa = Math.sin(d.angle);
  const x = x0 - ca * d.kick * 0.05;
  const y = look.gun.y - sa * d.kick * 0.05;
  let r = r0;
  for (let i = 0; i < next; i++) {
    const k = i === next - 1 && f !== null ? grow : 1;
    r = r0 * (1 - GUN_SHRINK * i) * (0.7 + 0.3 * k);
    const h = GUN_FLOOR * TALL * 0.8 * k;
    disc(x, y, up, r, h, color(PALETTE.ink));
    up += h;
  }
  if (eye > 0.01) {
    const out = r * 0.3 - d.kick * r * 0.25; // reaches out in front; kicks back when it fires
    W.blocks.add('slab', slab, { x: x + ca * out, y: y + sa * out, up, angle: d.angle, sx: r * 2.2 * eye, sy: r * 1.45 * eye, sh: 0.1 * eye }, color(PALETTE.road));
  }
  flash(x + ca * (r + 0.15), y + sa * (r + 0.15), up + 0.05, 0.08, d.kick);
}

/** A muzzle flash. */
function flash(x: number, y: number, up: number, r: number, kick: number): void {
  if (kick > 0.55) W.blocks.add('ball', ball, { x, y, up, sx: r * kick, sh: r * kick }, color('#fff6d8'));
}

/** Greyed by damage (almost all grey once broken) and while jammed. */
function worn(t: TowerLook, hex: string): THREE.Color {
  let c = color(hex);
  const hurt = t.maxHp ? 1 - t.hp! / t.maxHp : 0;
  if (hurt > 0) c = over(c, '#8a857d', t.hp! <= 0 ? 0.75 : 0.12 + 0.4 * hurt);
  if (t.jam! > 0) c = over(c, '#8a857d', 0.55);
  return c;
}

const BASE = 0.3; // the radius the towers' shapes are made at
const FLOOR_H = 0.17;
/** A tower: a floor, plus one per Power level, each a little smaller; a light eye on top (toward its target on a turret). */
function tower(t: TowerLook): void {
  const def = TOWERS[t.type];
  const k = t.kick;
  const ca = Math.cos(t.angle);
  const sa = Math.sin(t.angle);
  const floors = 1 + shown(t.upgrades && 'power' in t.upgrades ? t.upgrades.power : 0);
  const grow = floorGrowth(t, floors);
  const r0 = bodyRadius(t);
  const x = t.x - (def.turret ? ca * k * 0.06 : 0);
  const y = t.y - (def.turret ? sa * k * 0.06 : 0);
  const body = worn(t, def.color);
  const make = () => {
    const pts = shapePoints(def.shape, 0, 0, BASE);
    const soft = def.shape === 'circle' ? pts : traced((c) => addRoundedPolygon(c, pts, 0.055));
    return block(def.shape === 'circle' ? traced((c) => c.arc(0, 0, BASE, 0, Math.PI * 2)) : soft, FLOOR_H, 0.02);
  };
  let up = 0;
  let r = r0;
  for (let f = 0; f < floors; f++) {
    const g = f === floors - 1 && f > 0 ? grow : 1;
    r = r0 * (1 - FLOOR_SHRINK * f) * (g === 1 ? 1 : 0.7 + 0.3 * g);
    const sh = Math.max(0.02, g * Math.min(1, popIn(t)));
    W.blocks.add(def.shape, make, { x, y, up, sx: r / BASE, sh }, body);
    up += FLOOR_H * sh;
  }
  if (t.type === 'tesla') return coil(x, y, up, r, k, body);
  const out = def.turret ? r * 0.42 * (1 - 0.35 * k) : 0;
  const dy = def.shape === 'tri' ? r * 0.15 : 0;
  disc(x + ca * out, y + sa * out + dy, up - 0.005, r * (def.turret ? 0.26 : 0.22), 0.035, color(PALETTE.road));
  if (def.turret) flash(x + ca * (r + 0.1), y + sa * (r + 0.1), up - 0.05, 0.08, k);
}

/** The Tesla's coil on its top floor: a stem wound with rings and a light ball on it, which flares as it fires. */
function coil(x: number, y: number, up: number, r: number, kick: number, body: THREE.Color): void {
  disc(x, y, up - 0.01, r * 0.26, 0.3, body);
  for (let i = 0; i < 3; i++) disc(x, y, up + 0.03 + i * 0.085, r * (0.56 - 0.08 * i), 0.04, color(PALETTE.road));
  const b = r * (0.3 + 0.1 * kick);
  W.blocks.add('ball', ball, { x, y, up: up + 0.33, sx: b, sh: b }, over(body, '#fff6d8', 0.25 + 0.6 * kick));
}

/** A gate: the wall across its tunnel between two pillars, and the Guns' lookout post beside it. */
function gate(t: TowerLook): void {
  const p = gates.gatePose(t);
  const grow = popIn(t);
  const hit = t.hitAt == null ? 0 : Math.max(0, 1 - (S.clock - t.hitAt) / 0.3);
  const shudder = Math.sin(S.clock * 70) * 0.025 * hit;
  const broken = t.maxHp ? t.hp! <= 0 : false;
  const h = gates.heightOf(t) * Math.max(0.15, gates.standing(t)) * TALL;
  const top = color(broken ? gates.BROKEN : gates.METAL);
  W.blocks.add('slab', slab, { x: p.x + shudder, y: p.y, angle: p.angle, sx: gates.depthOf(t) * grow, sy: GATE_SPAN * 2 * grow, sh: h }, top);
  for (const q of gatePosts(t as never)) disc(q.x + shudder, q.y, 0, gates.pillarR(t) * grow, h + 0.12, top);
  const guns = gates.gunsOf(t);
  if (!guns || broken) return; // the wall torn down takes the gun with it, until repaired
  const m = gunMount(t as never);
  const post = gates.postH(t) * TALL;
  const deck = gates.DECK * TALL;
  disc(m.x, m.y, 0, gates.stemR(t) * grow, post, color(gates.METAL_SIDE));
  disc(m.x, m.y, post, gates.deckR(t) * grow, deck, color(gates.METAL));
  const up = post + deck;
  const ca = Math.cos(t.angle);
  const sa = Math.sin(t.angle);
  const dome = (0.12 + 0.02 * guns) * grow;
  const len = dome + 0.16 - 0.06 * t.kick; // recoil pulls the barrels in
  disc(m.x, m.y, up, dome, 0.14, color(gates.TURRET));
  for (let k = 0; k < guns; k++) {
    const off = (k - (guns - 1) / 2) * 0.07; // side by side
    W.blocks.add('slab', slab, { x: m.x - sa * off + (ca * len) / 2, y: m.y + ca * off + (sa * len) / 2, up: up + 0.04, angle: t.angle, sx: len, sy: 0.055, sh: 0.055 }, color(gates.TURRET));
  }
  disc(m.x + ca * dome * 0.35, m.y + sa * dome * 0.35, up + 0.135, dome * 0.32, 0.03, color(PALETTE.road));
}

const easeBack = (k: number) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/** One tier of an enemy's body, in its own coordinates (nose along +x). `trim`: a fixed colour that doesn't erode. */
interface Part {
  up: number;
  trim?: string;
  make: () => THREE.BufferGeometry;
}
const part = (up: number, h: number, soft: number, draw: Parameters<typeof traced>[0], trim?: string): Part => ({
  up,
  trim,
  make: () => block(traced(draw), h, soft),
});
/** A rounded bar centred at `x`. */
const bar = (x: number, w: number, d: number, r: number) => (c: Parameters<Parameters<typeof traced>[0]>[0]) => c.roundRect(x - w / 2, -d / 2, w, d, r);
const round = (r: number) => (c: Parameters<Parameters<typeof traced>[0]>[0]) => c.arc(0, 0, r, 0, Math.PI * 2);
/** A polygon with soft corners. */
const poly = (r: number, pts: number[][]) => (c: Parameters<Parameters<typeof traced>[0]>[0]) =>
  addRoundedPolygon(c, pts.map(([x, y]) => ({ x, y })), r);
const hex = (r: number) => Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r]);
const plus = (a: number, b: number) => [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]];
/** A long hull with cut corners, narrower at the nose. */
const hull = (l: number, w: number, cut: number) => [
  [l - cut * 1.5, -w], [l, -w + cut * 1.5], [l, w - cut * 1.5], [l - cut * 1.5, w], [-l + cut, w], [-l, w - cut], [-l, -w + cut], [-l + cut, -w],
];

/** The digger lies on its side: a round motor behind, a plain cone with two thin spiral grooves in front. */
const DRILL_R = 0.13; // its axis's height
const motor = () =>
  turned(-0.25, 0.0, (t) => {
    const end = Math.min(1, t / 0.16); // rounded behind; in front a flat face, which the grooves run straight into
    if (t === 1) return 0.0005;
    return Math.max(0.0005, 0.118 * Math.sqrt(1 - (1 - end) ** 2));
  });
const drill = () =>
  turned(0, 0.27, (t, a) => {
    const cone = 0.118 * (1 - t) ** 0.8;
    const thread = Math.sin(2 * a - t * Math.PI * 5);
    const cut = THREE.MathUtils.smoothstep(thread, 0.55, 0.8);
    return Math.max(0.0005, cone * (1 - 0.2 * cut));
  });

const GLASS = '#fbfaf7';
/** Every type in the towers' language: a low body in its own outline and size, a smaller tier on it, one small detail. */
const BODIES: Record<EnemyType, Part[]> = {
  grunt: [part(0, 0.11, 0.03, bar(0, 0.4, 0.25, 0.09)), part(0.11, 0.07, 0.025, bar(-0.035, 0.22, 0.18, 0.07))],
  fast: [part(0, 0.09, 0.035, bar(0, 0.5, 0.18, 0.09)), part(0.09, 0.05, 0.025, bar(-0.05, 0.24, 0.11, 0.055))],
  tank: [
    part(0, 0.11, 0.03, bar(0, 0.4, 0.28, 0.07)),
    part(0.11, 0.075, 0.025, round(0.095)),
    part(0.13, 0.04, 0.015, bar(0.13, 0.17, 0.045, 0.02)),
  ],
  armor: [
    part(0, 0.07, 0.02, poly(0.05, hull(0.225, 0.165, 0.05))),
    part(0.07, 0.07, 0.025, poly(0.05, hull(0.195, 0.135, 0.045))),
    part(0.14, 0.045, 0.02, poly(0.04, hull(0.125, 0.085, 0.03))),
  ],
  swarm: [part(0, 0.13, 0.055, round(0.13))],
  mini: [part(0, 0.13, 0.055, round(0.13))],
  split: [
    // two halves, ready to come apart
    part(0, 0.13, 0.03, poly(0.035, [[0.18, -0.012], [0.09, -0.156], [-0.09, -0.156], [-0.18, -0.012]])),
    part(0, 0.13, 0.03, poly(0.035, [[0.18, 0.012], [-0.18, 0.012], [-0.09, 0.156], [0.09, 0.156]])),
    part(0, 0.06, 0.01, poly(0.03, hex(0.15))),
  ],
  mend: [part(0, 0.12, 0.03, poly(0.035, plus(0.075, 0.19))), part(0.12, 0.025, 0.01, poly(0.015, plus(0.024, 0.085)), GLASS)],
  digger: [{ up: 0.13, make: motor }], // and the drill on its nose, which turns
  gunner: [part(0, 0.11, 0.035, round(0.15)), part(0.11, 0.08, 0.025, round(0.095))],
  // the largest: a long hull, one deck, a light
  boss: [
    part(0, 0.11, 0.035, bar(0, 0.44, 0.33, 0.12)),
    part(0.11, 0.07, 0.03, bar(-0.03, 0.24, 0.18, 0.085)),
  ],
};

/** An enemy: its tiers, turning pale from the rear as it loses health and tinted with frost when slowed. No outlines. */
function enemy(e: Enemy, withHouse: boolean): void {
  const def = ENEMIES[e.type];
  const health = clamp(e.hp / e.maxHp, 0, 1);
  const last = S.road.length - 1;
  const entering = e.dist > last - 1 && !e.tunnel;
  const arriving = withHouse && !e.tunnel && e.dist < DEPOT_RADIUS + 1;
  const into = entering ? W.entering : arriving ? W.arriving : W.blocks;
  if (entering) {
    // keep only what is on the road's side of its far end
    const a = roadPos(last).angle;
    const at = S.road[last];
    W.end.normal.set(Math.cos(a), 0, Math.sin(a));
    W.end.constant = -(at.x * Math.cos(a) + at.y * Math.sin(a));
  }
  const grow = e.age < 0.3 && !(e.dist > last - 1 && !e.tunnel) ? easeBack(e.age / 0.3) : 1;
  const scale = Math.max(0.01, def.size * grow * (0.82 + 0.18 * health));
  const wobble = e.flash * 0.12;
  const pose = {
    x: e.x,
    y: e.y,
    angle: e.angle + Math.sin(e.age * 40) * wobble + (def.spin?.(e) ?? 0),
    sx: scale * (1 + wobble),
    sy: scale * (1 - wobble * 0.6),
    sh: scale,
  };
  const flash = e.flash * 0.75;
  // slowed: tinted with frost; hit: a white blink
  const tone = (hex: string): THREE.Color => {
    const c = e.slow > 0 ? over(color(hex), TOWERS.frost.color, 0.45) : color(hex);
    return flash > 0 ? over(c, '#ffffff', flash) : c;
  };
  for (const p of BODIES[e.type])
    into.add(p, p.make, { ...pose, up: p.up * scale, health: p.trim ? undefined : health }, tone(p.trim ?? def.color));
  if (e.hp <= 0) return;
  const ca = Math.cos(pose.angle);
  const sa = Math.sin(pose.angle);
  if (e.type === 'digger') {
    // the drill turns, fast while it digs or pounds a gate
    into.add('drill', drill, { ...pose, up: DRILL_R * scale, roll: e.age * (e.digging || e.atGate ? 14 : 3), health }, tone(def.color));
  } else if (e.type === 'gunner') {
    const a = e.aim ?? e.angle;
    const gun = tone(def.color);
    into.add('slab', slab, { x: e.x + Math.cos(a) * 0.15, y: e.y + Math.sin(a) * 0.15, up: 0.13 * scale, angle: a, sx: 0.24, sy: 0.06, sh: 0.06 }, gun);
  } else if (e.type === 'boss') {
    // its light breathes
    const r = (0.036 + 0.004 * Math.sin(e.age * 4)) * scale;
    into.add('puck', puck, { x: e.x, y: e.y, up: 0.175 * scale, sx: r, sh: 0.02 * scale }, color(PALETTE.road));
  }
}

/**
 * Shots keep to the ground's plane in the rules, which start (and aim) them off the roof or the helicopter by that
 * much up the map. Here that offset turns back into height, eased out on the way to the target.
 */
const FLY = 0.16; // how high a plain shot flies
const seen = new WeakMap<Bullet, { x: number; y: number; back: number; up: number }>();
function shot(b: Bullet): void {
  let s = seen.get(b);
  if (!s) {
    const missile = 'arc' in b && b.arc;
    const look = house();
    if (missile) s = { x: b.x, y: b.y, back: look.gun.y - gunTop(S.depot.upgrades.guard).y, up: roofUp() + GUN_FLOOR * TALL * shown(S.depot.upgrades.guard) };
    else if (b.color === HELI_COLOR && S.heli) s = { x: b.x, y: b.y, back: S.heli.y - b.y, up: (S.heli.y - b.y) * HELI_TALL };
    else s = { x: b.x, y: b.y, back: 0, up: FLY };
    seen.set(b, s);
  }
  const gone = Math.hypot(b.x - s.x, b.y - s.y);
  const left = Math.hypot(b.target.x - b.x, b.target.y - b.y);
  const p = gone / Math.max(1e-6, gone + left);
  const y = b.y + s.back * (1 - p);
  let up = s.up + (FLY - s.up) * p;
  if ('arc' in b && b.arc) {
    up += 4 * b.arc.peak * TALL * p * (1 - p);
    const a = Math.atan2(b.target.y - b.y, b.target.x - b.x);
    const len = Math.min(1.1, b.speed * 0.05);
    const warm = 'warm' in b && b.warm ? 0.02 * Math.sin(S.time * 50) : 0;
    // a red bead with a light nose, and a pale streak behind it that stretches as it speeds up
    W.blocks.add('ball', ball, { x: b.x, y, up, angle: a, sx: 0.12 + warm, sy: 0.085 + warm, sh: 0.085 + warm }, color(b.color));
    W.blocks.add('ball', ball, { x: b.x + Math.cos(a) * 0.09, y: y + Math.sin(a) * 0.09, up, sx: 0.045, sh: 0.045 }, color(PALETTE.road));
    if (len > 0.04)
      W.blocks.add('ball', ball, { x: b.x - Math.cos(a) * len * 0.5, y: y - Math.sin(a) * len * 0.5, up, angle: a, sx: len * 0.5, sy: 0.035, sh: 0.035 }, over(color(PALETTE.danger), PALETTE.ground, 0.55));
    return;
  }
  const l = Math.hypot(b.x - b.px, b.y - b.py);
  const a = Math.atan2(b.y - b.py, b.x - b.px);
  W.blocks.add('ball', ball, { x: (b.x + b.px) / 2, y: y + (b.py - b.y) / 2, up, angle: a, sx: l / 2 + 0.05, sy: 0.05, sh: 0.05 }, color(b.color));
}

/** Beams, bolts and shards; the rest of the effects lie on the ground. */
function effects(): void {
  for (const f of S.effects) {
    if (f.t < 0) continue;
    const k = f.t / f.life;
    if (f.kind === 'line') {
      const l = Math.hypot(f.x2 - f.x1, f.y2 - f.y1);
      const w = f.width * (1 - k);
      W.blocks.add('slab', slab, { x: (f.x1 + f.x2) / 2, y: (f.y1 + f.y2) / 2, up: FLY, angle: Math.atan2(f.y2 - f.y1, f.x2 - f.x1), sx: l, sy: w, sh: w }, color(f.color));
    } else if (f.kind === 'bolt') {
      const pts = boltPoints(f);
      const w = f.width * (1 - k ** 3); // full for most of its life, then gone
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]];
        W.blocks.add('slab', slab, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, up: FLY, angle: Math.atan2(b.y - a.y, b.x - a.x), sx: Math.hypot(b.x - a.x, b.y - a.y) + w * 0.5, sy: w, sh: w }, color(f.color));
        W.blocks.add('slab', slab, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, up: FLY + w * 0.7, angle: Math.atan2(b.y - a.y, b.x - a.x), sx: Math.hypot(b.x - a.x, b.y - a.y), sy: w * 0.4, sh: w * 0.4 }, color('#fff6d8')); // a white-hot core
      }
    } else if (f.kind === 'shard') {
      const s = f.size * 2 * (1 - k);
      W.blocks.add('slab', slab, { x: f.x, y: f.y, up: 0.35 * 4 * k * (1 - k), angle: f.rot, sx: s, sy: s * 0.6, sh: s * 0.6 }, color(f.color));
    }
  }
}

const HELI_TALL = 1.5;
/** The flyer: a stack of round floors with a light eye, and a ring of lift under it in the air. */
function heli(): void {
  const q = heliPose();
  if (!q) return;
  const { h, scale } = q;
  const ca = Math.cos(h.angle);
  const sa = Math.sin(h.angle);
  const x = q.x - ca * 0.03 * h.kick;
  const y = q.y - sa * 0.03 * h.kick;
  let up = q.height * HELI_TALL;
  const lift = Math.min(1, h.alt * 1.5);
  if (lift > 0.01) {
    const breathe = 0.5 + 0.5 * Math.sin(S.time * 5);
    const make = () => new THREE.TorusGeometry(1, 0.08, 8, 48).rotateX(Math.PI / 2).toNonIndexed();
    W.blocks.add('halo', make, { x, y, up, sx: (BODY_R + 0.07 + 0.05 * breathe) * scale, sh: 0.2 * lift }, over(color(HELI_COLOR), PALETTE.ground, 0.4));
  }
  let r = BODY_R * scale;
  for (let f = 0; f < Math.min(3, Math.max(1, S.depot.upgrades.heli)); f++) {
    r = BODY_R * scale * (1 - 0.13 * f);
    disc(x, y, up, r, 0.12 * scale, color(HELI_COLOR));
    up += 0.12 * scale;
  }
  disc(x + ca * r * 0.42, y + sa * r * 0.42, up - 0.005, r * 0.28, 0.03, color(PALETTE.road));
  flash(x + ca * (r + 0.08), y + sa * (r + 0.08), up - 0.05, 0.06, h.kick);
}
