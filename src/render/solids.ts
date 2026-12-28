// The 3D shapes: every standing thing is a few solid blocks, each an outline (the same ones the flat drawing uses)
// pulled up to a height, its top edge a little rounded. Blocks of one shape are drawn in one go.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../core/types';

/** Records a canvas-style path as points, so outlines written for the canvas can be given a height. */
export class Outline {
  /** Radians a round corner goes per straight piece; finer for pictures seen from close by (studio/). */
  static step = 0.14;
  points: Point[] = [];
  beginPath(): void {
    this.points = [];
  }
  closePath(): void {}
  moveTo(x: number, y: number): void {
    this.points = [{ x, y }];
  }
  lineTo(x: number, y: number): void {
    const p = this.points.at(-1);
    if (!p || Math.hypot(p.x - x, p.y - y) > 1e-5) this.points.push({ x, y });
  }
  arc(x: number, y: number, r: number, a0: number, a1: number): void {
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / Outline.step));
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      this.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    const p = this.points.at(-1)!;
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      const u = 1 - t;
      this.lineTo(u * u * p.x + 2 * u * t * cx + t * t * x, u * u * p.y + 2 * u * t * cy + t * t * y);
    }
  }
  arcTo(ax: number, ay: number, bx: number, by: number, r: number): void {
    const p = this.points.at(-1)!;
    const l1 = Math.hypot(p.x - ax, p.y - ay);
    const l2 = Math.hypot(bx - ax, by - ay);
    const ux = (p.x - ax) / l1;
    const uy = (p.y - ay) / l1;
    const vx = (bx - ax) / l2;
    const vy = (by - ay) / l2;
    const half = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy))) / 2;
    if (!(l1 > 1e-6 && l2 > 1e-6) || r < 1e-4 || half > 1.56) return this.lineTo(ax, ay);
    const reach = r / Math.tan(half);
    const mid = r / Math.sin(half);
    const bl = Math.hypot(ux + vx, uy + vy) || 1;
    const cx = ax + ((ux + vx) / bl) * mid;
    const cy = ay + ((uy + vy) / bl) * mid;
    const a0 = Math.atan2(ay + uy * reach - cy, ax + ux * reach - cx);
    let turn = Math.atan2(ay + vy * reach - cy, ax + vx * reach - cx) - a0;
    turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
    this.arc(cx, cy, r, a0, a0 + turn);
  }
  roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const q = Math.PI / 2;
    this.points = [];
    this.arc(x + r, y + r, r, 2 * q, 3 * q);
    this.arc(x + w - r, y + r, r, 3 * q, 4 * q);
    this.arc(x + w - r, y + h - r, r, 0, q);
    this.arc(x + r, y + h - r, r, q, 2 * q);
  }
  /** Itself, for the functions that draw on a canvas or a Path2D. */
  get as(): CanvasRenderingContext2D & Path2D {
    return this as unknown as CanvasRenderingContext2D & Path2D;
  }
}

/** The outline `draw` traces. */
export function traced(draw: (c: CanvasRenderingContext2D & Path2D) => void): Point[] {
  const o = new Outline();
  draw(o.as);
  return o.points;
}

const loop = (pts: Point[]): THREE.Vector2[] => {
  const out = pts.map((p) => new THREE.Vector2(p.x, p.y));
  if (out.length > 1 && out[0].distanceTo(out.at(-1)!) < 1e-5) out.pop();
  return out;
};

/**
 * A block: `outline` (map coordinates) standing `height` tall, its edges rounded by `soft`; `grow` widens it,
 * `hole` cuts a second outline out of it.
 */
export function block(outline: Point[], height: number, soft: number, grow = 0, hole?: Point[]): THREE.BufferGeometry {
  const shape = new THREE.Shape(loop(outline));
  if (hole) shape.holes.push(new THREE.Path(loop(hole)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1e-3, height - soft), // the lower rounding is under the ground, so shadows start at the foot
    bevelEnabled: true,
    bevelThickness: soft,
    bevelSize: soft,
    bevelOffset: grow - soft,
    bevelSegments: 3,
  });
  // drawn in the map's plane, pulled toward the viewer: lay it down (map y → depth) with its foot on the ground
  g.rotateX(Math.PI / 2);
  g.translate(0, height - soft, 0);
  return toCreasedNormals(g, 0.7);
}

/**
 * A solid turned on a lathe, lying along x from `x0` to `x1`, its axis at height 0: `radius` along it (0..1), at a turn
 * of `a` round it.
 */
export function turned(x0: number, x1: number, radius: (t: number, a: number) => number, rows = 96, sides = 72): THREE.BufferGeometry {
  const at: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const r = radius(i / rows, a);
      at.push(x0 + ((x1 - x0) * i) / rows, Math.cos(a) * r, Math.sin(a) * r);
      if (i === rows) continue;
      const k = i * sides + j;
      const next = i * sides + ((j + 1) % sides);
      faces.push(k, next, k + sides, next, next + sides, k + sides);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(faces);
  return toCreasedNormals(g, 0.9);
}

/** Never eroded: see `health` below. */
const WHOLE = 99;

/** What is drawn this frame, one instanced mesh per shape; filled anew every frame. */
export class Blocks {
  private kinds = new Map<unknown, { mesh: THREE.InstancedMesh; health: THREE.InstancedBufferAttribute; n: number; idle: number }>();
  private m = new THREE.Matrix4();
  constructor(
    private scene: THREE.Scene,
    private material: THREE.Material,
  ) {}

  /**
   * One block of the shape `key` (made by `make` the first time): at map point (x, y), its foot `up` above the
   * ground, turned by `angle` (and round its own length by `roll`), scaled along its own length, height and width. `health`: the share of an enemy's body still
   * solid, from its nose back; the rest is drawn pale.
   */
  add(
    key: unknown,
    make: () => THREE.BufferGeometry,
    at: { x: number; y: number; up?: number; angle?: number; sx?: number; sh?: number; sy?: number; health?: number; roll?: number },
    color: THREE.Color,
  ): void {
    let k = this.kinds.get(key);
    if (!k || k.n === k.mesh.instanceMatrix.count) this.kinds.set(key, (k = this.grown(k, make)));
    const { x, y, up = 0, angle = 0, sx = 1, sh = 1, sy = sx, roll = 0 } = at;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const q = Math.cos(roll);
    const p = Math.sin(roll);
    // prettier-ignore
    this.m.set(
      c * sx, -s * sy * p, -s * sy * q, x,
      0, sh * q, -sh * p, up,
      s * sx, c * sy * p, c * sy * q, y,
      0, 0, 0, 1,
    );
    k.mesh.setMatrixAt(k.n, this.m);
    k.mesh.setColorAt(k.n, color);
    k.health.setX(k.n, at.health ?? WHOLE);
    k.n++;
  }

  private grown(old: ReturnType<Blocks['kinds']['get']>, make: () => THREE.BufferGeometry) {
    const room = old ? old.n * 2 : 8;
    const geometry = old ? old.mesh.geometry.clone() : make();
    const health = new THREE.InstancedBufferAttribute(new Float32Array(room), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('health', health);
    const mesh = new THREE.InstancedMesh(geometry, this.material, room);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false; // the caller only adds what is in view
    if (old) {
      mesh.instanceMatrix.array.set(old.mesh.instanceMatrix.array);
      mesh.setColorAt(0, new THREE.Color()); // makes the colours' buffer
      mesh.instanceColor!.array.set(old.mesh.instanceColor!.array);
      health.array.set(old.health.array);
      this.drop(old.mesh);
    }
    this.scene.add(mesh);
    return { mesh, health, n: old?.n ?? 0, idle: 0 };
  }

  private drop(mesh: THREE.InstancedMesh): void {
    this.scene.remove(mesh);
    mesh.geometry.dispose();
    mesh.dispose();
  }

  /** Before a frame's blocks are added. */
  begin(): void {
    for (const k of this.kinds.values()) k.n = 0;
  }
  /** After them: hands the lists to the GPU, and lets go of shapes unseen for a while (an old game's house, far mountains). */
  end(): void {
    for (const [key, k] of this.kinds) {
      k.idle = k.n ? 0 : k.idle + 1;
      if (k.idle > 600) {
        this.drop(k.mesh);
        this.kinds.delete(key);
        continue;
      }
      k.mesh.count = k.n;
      k.mesh.visible = k.n > 0;
      if (!k.n) continue;
      k.mesh.instanceMatrix.needsUpdate = k.health.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
    }
  }
}

/** The blocks' matte material: flat colour, an eroded body's rear pale (`pale`). */
export function matte(pale: string): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.pale = { value: new THREE.Color(pale) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float health;\nvarying float vSolid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSolid = position.x - 0.3 + 0.6 * health;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 pale;\nvarying float vSolid;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vSolid < 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, pale, 0.68);');
  };
  return m;
}
