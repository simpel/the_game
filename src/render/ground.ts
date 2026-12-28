// The ground in 3D: lakes, grass, tunnels, the house's paving and the road as flat shapes lying on it, built once and
// kept, and the marks on top (pen.ts). Moving the map then only moves the camera; nothing here is redrawn for it.
import * as THREE from 'three';
import { REGION, ROAD_WIDTH } from '../config/balance';
import { PALETTE, TERRAIN_COLORS } from '../config/palette';
import { S } from '../core/state';
import type { Point } from '../core/types';
import { cellOpen, tunnelCurve } from '../enemies/digger/tunnels';
import { curveAt, dedupe } from '../geometry/polyline';
import { roadOutline } from '../world/road';
import { objectOutlines, regionObject } from '../world/terrain';
import { drawAlarm, drawDepotField, drawHitFlash } from './depot';
import { drawEffects } from './effects';
import { APRON_CORNER, APRON_RISE, apronOutline, ASPHALT, drawPadRing, PLATE_CORNER, PLATE_HALF, PLATE_RISE, yardLook } from './heli';
import { addFloorPath } from './house';
import { drawBuildSpots, drawRanges } from './overlays';
import { withPen, type Pen } from './pen';
import { drawShock } from './shock';
import { addRoundedPolygon } from './softShapes';
import { Outline, traced } from './solids';
import { drawTowerFoot } from './towers';
import { DIRT, hash, TUNNEL_EDGE, TUNNEL_FILL } from './tunnels';
import { yard } from '../sim/heli';

/** Corner rounding of the road and the terrain, in cells. */
const CORNER = 0.36;
/** What lies over what, bottom up; the shadows (scene.ts) come between the shapes and the marks,
 *  except the tunnels' own marks, which stay under the road. */
const LAYER = { terrain: 0, tunnel: 10, paving: 20, road: 30 };
export const SHADOW_LAYER = 40;
const MARK_LAYER = 50;

/** Flat shapes, each kept until it has not been drawn for a while or its `version` changes. */
class Sheets {
  private kept = new Map<unknown, { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>; version: unknown; idle: number }>();
  private inks = new Map<string, THREE.MeshBasicMaterial>();
  constructor(private scene: THREE.Scene) {}

  add(key: unknown, version: unknown, make: () => THREE.BufferGeometry, color: string, layer: number, at?: { x: number; y: number; k: number }): void {
    let s = this.kept.get(key);
    if (!s) {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(make(), this.ink(color));
      mesh.renderOrder = layer;
      this.kept.set(key, (s = { mesh, version, idle: 0 }));
      this.scene.add(mesh);
    } else if (s.version !== version) {
      s.mesh.geometry.dispose();
      s.mesh.geometry = make();
      s.version = version;
    }
    s.idle = 0;
    s.mesh.visible = true;
    if (at) {
      s.mesh.position.set(at.x, 0, at.y);
      s.mesh.scale.set(at.k, 1, at.k);
    }
  }
  // drawn after the solids and in layer order: hidden by what stands in front, never by each other
  private ink(color: string): THREE.MeshBasicMaterial {
    let m = this.inks.get(color);
    if (!m) this.inks.set(color, (m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false })));
    return m;
  }
  begin(): void {
    for (const s of this.kept.values()) {
      s.mesh.visible = false;
      s.idle++;
    }
  }
  end(): void {
    for (const [key, s] of this.kept)
      if (s.idle > 600) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        this.kept.delete(key);
      }
  }
}

/** An outline filled, lying on the ground. */
function sheet(outline: Point[]): THREE.BufferGeometry {
  return new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y)))).rotateX(Math.PI / 2);
}

/** A band `half` to each side of a line; `cap`: the radius its ends' corners are rounded to (`half`: round ends, which reach past the line). */
function band(line: Point[], half: number, cap: number, beyond: boolean): THREE.BufferGeometry {
  const pts = line.map((p) => ({ ...p, w: half }));
  const ends = (from: number, to: number) => {
    // the last stretch, stepped in to a rounded end
    const a = pts[from];
    const b = pts[to];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const r = beyond ? cap : Math.min(cap, l * 0.9);
    const ux = (b.x - a.x) / l;
    const uy = (b.y - a.y) / l;
    const base = beyond ? 0 : -r;
    return Array.from({ length: 10 }, (_, i) => {
      const s = Math.sin(((i + (beyond ? 1 : 0)) / (beyond ? 10 : 9)) * (Math.PI / 2)) * r;
      return { x: b.x + ux * (base + s), y: b.y + uy * (base + s), w: half - r + Math.sqrt(Math.max(0, r * r - s * s)) };
    });
  };
  const last = ends(pts.length - 2, pts.length - 1);
  const first = beyond ? ends(1, 0).reverse() : [];
  const all = [...first, ...(beyond ? pts : pts.slice(0, -1)), ...last];
  const at = new Float32Array(all.length * 6);
  const faces: number[] = [];
  all.forEach((p, i) => {
    const a = all[Math.max(0, i - 1)];
    const b = all[Math.min(all.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (-(b.y - a.y) / l) * p.w;
    const ny = ((b.x - a.x) / l) * p.w;
    at.set([p.x + nx, 0, p.y + ny, p.x - nx, 0, p.y - ny], i * 6);
    if (i) faces.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setIndex(faces);
  return g;
}

/** A line of straight legs with its corners rounded, keeping the road's width round the bend. */
function rounded(points: Point[], radius: number): Point[] {
  const o = new Outline();
  o.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y);
    const l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const cos = ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (l1 * l2);
    const tan = Math.sqrt(Math.max(0, 1 - cos) / (1 + cos));
    if (tan > 1e-4) o.arcTo(b.x, b.y, c.x, c.y, Math.min(radius, (0.45 * Math.min(l1, l2)) / tan));
  }
  const end = points.at(-1)!;
  o.lineTo(end.x, end.y);
  return o.points;
}

/** The marks: every one a square on the ground with its shape cut out in the shader, so edges stay sharp at any zoom. */
class Marks implements Pen {
  private room = 0;
  private n = 0;
  private data: THREE.InstancedBufferAttribute[] = [];
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private inks = new Map<string, number[]>();

  constructor(scene: THREE.Scene, layer: number) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { pad: { value: 0 } },
      vertexShader: `
        attribute vec4 place; // x, y, radius (a bar: half its length), half the width
        attribute vec4 shape; // kind, start or heading, sweep, dash length
        attribute vec4 ink;
        attribute float extra; // dash and gap together; a glow: its strength three quarters out
        uniform float pad;
        varying vec2 p;
        varying vec4 vPlace, vShape, vInk;
        varying float vExtra;
        void main() {
          p = position.xz * (place.z + place.w + pad);
          vPlace = place; vShape = shape; vInk = ink; vExtra = extra;
          gl_Position = projectionMatrix * viewMatrix * vec4(place.x + p.x, 0.0, place.y + p.y, 1.0);
        }`,
      fragmentShader: `
        varying vec2 p;
        varying vec4 vPlace, vShape, vInk;
        varying float vExtra;
        const float TAU = 6.28318530718;
        void main() {
          float r = vPlace.z, w = vPlace.w, d = length(p);
          float px = max(length(fwidth(p)) * 0.7, 1e-6);
          float alpha = vInk.a, dist;
          if (vShape.x < 0.5) {
            float a = mod(atan(p.y, p.x) - vShape.y, TAU);
            dist = abs(d - r) - w;
            if (vShape.z < TAU - 1e-3 && a > vShape.z) {
              float b = vShape.y + vShape.z;
              dist = min(length(p - r * vec2(cos(vShape.y), sin(vShape.y))), length(p - r * vec2(cos(b), sin(b)))) - w;
            }
            if (vShape.w > 0.0) alpha *= clamp(0.5 - (abs(mod(a * r, vExtra) - vShape.w * 0.5) - vShape.w * 0.5) / px, 0.0, 1.0);
          } else if (vShape.x < 1.5) {
            float c = cos(vShape.y), s = sin(vShape.y);
            vec2 q = vec2(c * p.x + s * p.y, c * p.y - s * p.x);
            dist = length(vec2(max(abs(q.x) - r, 0.0), q.y)) - w;
          } else {
            float t = clamp((d - w) / max(r, 1e-6), 0.0, 1.0);
            alpha *= t < 0.75 ? mix(1.0, vExtra, t / 0.75) : mix(vExtra, 0.0, (t - 0.75) / 0.25);
            dist = d - r - w;
          }
          alpha *= clamp(0.5 - dist / px, 0.0, 1.0);
          if (alpha <= 0.002) discard;
          gl_FragColor = vec4(vInk.rgb, alpha); // the palette's colours as they are
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = layer;
    this.grow(256);
    scene.add(this.mesh);
  }

  private grow(room: number): void {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = [4, 4, 4, 1].map((size, i) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * size), size).setUsage(THREE.DynamicDrawUsage);
      if (this.room) (a.array as Float32Array).set(this.data[i].array);
      g.setAttribute(['place', 'shape', 'ink', 'extra'][i], a);
      return a;
    });
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.room = room;
  }

  private put(x: number, y: number, r: number, w: number, kind: number, from: number, sweep: number, on: number, extra: number, color: string, alpha: number): void {
    if (alpha <= 0) return;
    if (this.n === this.room) this.grow(this.room * 2);
    let c = this.inks.get(color);
    if (!c) this.inks.set(color, (c = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)));
    const [place, shape, ink, more] = this.data;
    place.setXYZW(this.n, x, y, r, w);
    shape.setXYZW(this.n, kind, from, sweep, on);
    ink.setXYZW(this.n, c[0], c[1], c[2], Math.min(1, alpha));
    more.setX(this.n++, extra);
  }

  disc: Pen['disc'] = (x, y, r, color, alpha = 1) => this.put(x, y, 0, r, 0, 0, 7, 0, 0, color, alpha);
  ring: Pen['ring'] = (x, y, r, width, color, alpha = 1, { from = 0, sweep = 7, dash } = {}) =>
    this.put(x, y, r, width / 2, 0, from, sweep, dash?.[0] ?? 0, dash ? dash[0] + dash[1] : 0, color, alpha);
  bar: Pen['bar'] = (x1, y1, x2, y2, width, color, alpha = 1) =>
    this.put((x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) / 2, width / 2, 1, Math.atan2(y2 - y1, x2 - x1), 0, 0, 0, color, alpha);
  glow: Pen['glow'] = (x, y, r0, r1, color, alpha, mid) => this.put(x, y, r1 - r0, r0, 2, 0, 0, 0, mid, color, alpha);

  begin(pixel: number): void {
    this.n = 0;
    this.mesh.material.uniforms.pad.value = pixel * 2;
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of this.data) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

export class Ground {
  private sheets: Sheets;
  private marks: Marks;
  /** What marks the tunnels: over their floor, under the road and the paving. */
  private under: Marks;
  constructor(scene: THREE.Scene) {
    this.sheets = new Sheets(scene);
    this.marks = new Marks(scene, MARK_LAYER);
    this.under = new Marks(scene, LAYER.tunnel + 2);
  }

  /** What lies between v0 and v1; `pixel`: a screen pixel in cells; `house`: with the paving round it. */
  draw(v0: Point, v1: Point, pixel: number, house = true): void {
    const inView = (p: Point) => p.x > v0.x - 1 && p.x < v1.x + 1 && p.y > v0.y - 1 && p.y < v1.y + 1;
    this.sheets.begin();
    this.marks.begin(pixel);
    this.under.begin(pixel);
    this.terrain(v0, v1);
    if (house) this.paving();
    this.road();
    this.tunnels(inView);
    withPen(this.marks, () => {
      drawBuildSpots(v0, v1);
      if (house) drawPadRing();
      drawDepotField();
      drawAlarm();
      drawRanges();
      drawEffects(false);
      drawHitFlash();
      for (const t of S.towers) if (inView(t)) drawTowerFoot(t);
      drawShock();
    });
    this.sheets.end();
    this.marks.end();
    this.under.end();
  }

  /** Lakes and grass (mountains stand: scene.ts). */
  private terrain(v0: Point, v1: Point): void {
    for (let rx = Math.floor(v0.x / REGION) - 1; rx <= Math.floor(v1.x / REGION) + 1; rx++)
      for (let ry = Math.floor(v0.y / REGION) - 1; ry <= Math.floor(v1.y / REGION) + 1; ry++) {
        const o = regionObject(rx, ry);
        if (!o || o.kind === 'mtn') continue;
        const colors = TERRAIN_COLORS[o.kind];
        objectOutlines(o).forEach(([loop], i) => {
          if (loop.length > 2) this.sheets.add(loop, 0, () => sheet(traced((c) => addRoundedPolygon(c, loop, CORNER))), colors[i], LAYER.terrain + i);
        });
      }
  }

  private paving(): void {
    const pts = apronOutline();
    const make = (dy: number) => () => sheet(traced((c) => addFloorPath(c, pts, APRON_CORNER, 0, dy)));
    const id = `${S.seed}/${pts.map((p) => p.x + p.y).join()}`;
    this.sheets.add('kerb', id, make(0), PALETTE.roadEdge, LAYER.paving);
    this.sheets.add('apron', id, make(-APRON_RISE), ASPHALT, LAYER.paving + 1);
    const pad = yardLook();
    if (!pad || pad.plate <= 0.01) return;
    const c = yard();
    const plate = () => sheet(traced((o) => o.roundRect(-PLATE_HALF, -PLATE_HALF, PLATE_HALF * 2, PLATE_HALF * 2, PLATE_CORNER)));
    this.sheets.add('plate side', 0, plate, PALETTE.dirt, LAYER.paving + 2, { x: c.x, y: c.y - APRON_RISE, k: pad.plate });
    this.sheets.add('plate', 0, plate, PALETTE.tunnelFill, LAYER.paving + 3, { x: c.x, y: c.y - APRON_RISE - PLATE_RISE, k: pad.plate });
  }

  private roadSeen: { road: unknown; cells: number; drawn: number } = { road: null, cells: 0, drawn: -1 };
  private road(): void {
    const seen = this.roadSeen;
    if (seen.road !== S.road || seen.cells !== S.road.length || seen.drawn !== S.drawnLength)
      this.roadSeen = { road: S.road, cells: S.road.length, drawn: S.drawnLength };
    const half = ROAD_WIDTH / 2;
    this.sheets.add('road', this.roadSeen, () => band(rounded(dedupe(roadOutline(S.drawnLength)), CORNER + half), half, 0.3, false), PALETTE.road, LAYER.road);
  }

  /** A dug tunnel is a band of dirt with a sparse speckle; the planned part a pulsing dotted line. */
  private tunnels(inView: (p: Point) => boolean): void {
    for (const t of S.tunnels) {
      const c = tunnelCurve(t);
      const last = t.cells.length - 1;
      const seed = t.entry * 31 + t.exit * 7;
      const runs: Point[][] = [];
      const planned: Point[] = [];
      let run: Point[] | null = null;
      const walk = (i: number, f0: number, f1: number, into: Point[]) => {
        const steps = Math.max(1, Math.ceil(6 * (f1 - f0)));
        for (let s = 0; s <= steps; s++) {
          const p = curveAt(c, i, f0 + ((f1 - f0) * s) / steps);
          const q = into.at(-1);
          if (!q || Math.hypot(q.x - p.x, q.y - p.y) > 1e-3) into.push(p);
        }
      };
      let shape = '';
      for (let i = 0; i < c.length - 1; i++) {
        const open = cellOpen(t, Math.min(i, last)) ? 1 : i === t.dug ? t.progress : 0;
        if (open > 0) {
          if (!run) runs.push((run = []));
          walk(i, 0, open, run);
          this.dirt(c, i, open, seed, inView);
        }
        if (open < 1) {
          run = null;
          walk(i, open, 1, planned);
        }
        shape += open.toFixed(3);
      }
      runs.forEach((line, k) => {
        if (line.length < 2) return;
        const part = (half: number) => () => band(line, half, half, true);
        this.sheets.add(this.key(t, k * 2), shape, part((TUNNEL_FILL + TUNNEL_EDGE) / 2), PALETTE.tunnelEdge, LAYER.tunnel);
        this.sheets.add(this.key(t, k * 2 + 1), shape, part(TUNNEL_FILL / 2), PALETTE.tunnelFill, LAYER.tunnel + 1);
      });
      const pulse = 0.45 + 0.25 * Math.sin(S.time * 4);
      let next = 0;
      let gone = 0;
      for (let i = 1; i < planned.length; i++) {
        const [a, b] = [planned[i - 1], planned[i]];
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        for (; next < gone + l; next += 0.23) {
          const k = (next - gone) / l;
          const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
          const h = 0.025 / (l || 1);
          if (inView(p)) this.under.bar(p.x - (b.x - a.x) * h, p.y - (b.y - a.y) * h, p.x + (b.x - a.x) * h, p.y + (b.y - a.y) * h, 0.09, '#9a7b55', pulse);
        }
        gone += l;
      }
    }
  }
  private keys = new WeakMap<object, object[]>();
  private key(t: object, i: number): object {
    let k = this.keys.get(t);
    if (!k) this.keys.set(t, (k = []));
    return (k[i] ??= {});
  }

  /** A few pebbles and short scratches along a tunnel's floor, the same every frame. */
  private dirt(c: Point[], i: number, open: number, seed: number, inView: (p: Point) => boolean): void {
    for (let j = 0; j < 3; j++) {
      const f = (j + hash(seed + i, j)) / 3;
      if (f > open) continue;
      const q = curveAt(c, i, f);
      if (!inView(q)) continue;
      const off = (hash(i, seed + j) - 0.5) * TUNNEL_FILL * 0.6;
      const x = q.x + q.nx * off;
      const y = q.y + q.ny * off;
      const l = 0.035 + 0.025 * hash(i, j);
      if (hash(seed, i * 3 + j) < 0.55) this.under.disc(x, y, 0.016 + 0.012 * hash(j, i), DIRT, 0.55);
      else this.under.bar(x - q.tx * l, y - q.ty * l, x + q.tx * l, y + q.ty * l, 0.022, DIRT, 0.55);
    }
  }
}
