// The house's helicopter (its Helipad branch). Launched by hand from the pad beside the house: it lifts off,
// flies straight at a boss if one is on the map, else up the road (holding wherever something is in reach),
// and fires until its ammo or fuel runs out; then it flies home, lands and rearms. Gunners can shoot it
// down: then a new one is built from the house menu.
import {
  HELI_AMMO_UP,
  HELI_BUILD_TIME,
  HELI_HEIGHT,
  HELI_HP_UP,
  HELI_LIFT,
  HELI_REARM,
} from "../config/balance";
import { emit } from "../core/events";
import { rule } from "../core/numbers";
import { S } from "../core/state";
import type { Enemy, Heli, Point } from "../core/types";
import { atan2, cos, hypot, ipow, sin } from "../core/dmath";
import { house } from "../world/house";
import { roadPos } from "../world/road";
import { ring, shards, spark } from "./effects";

export const HELI_COLOR = "#e0a33c";

/** Half the yard's side, in cells, and the paved gap between it and the house. */
export const YARD_HALF = 0.5;
export const YARD_GAP = 0.3;

/**
 * The yard the helicopter stands on: a square of paving a little way off the house, off the road (so a wall, built round the house
 * and the yard together, has it inside). Straight back from the road if that is not up the screen; else to the
 * side (left first): the house's floors rise up the screen and would stand over a yard behind it. Its centre and
 * the way it faces (out from the house). Fixed per run: the house plan and the road's first cell never change.
 */
export function yard(): { x: number; y: number; ux: number; uy: number } {
  const r = S.road[1] ?? { x: 1, y: 0 };
  const d = hypot(r.x, r.y) || 1;
  const bx = -r.x / d;
  const by = -r.y / d;
  // back from the road, unless that is up the screen: then the side further left
  let [ux, uy] = [bx, by];
  if (by < -0.5) [ux, uy] = -by <= by ? [-by, bx] : [by, -bx];
  // how far the house reaches that way, then the yard a little way off it (paved between)
  let reach = 0;
  for (const q of house().ground.outline) reach = Math.max(reach, q.x * ux + q.y * uy);
  const out = reach + YARD_GAP + YARD_HALF;
  return { x: ux * out, y: uy * out, ux, uy };
}

/** Where the helicopter stands: the middle of its yard. */
export const padSpot = (): Point => {
  const y = yard();
  return { x: y.x, y: y.y };
};

/** The helicopter's numbers at a Helipad level (1 = just built): harder, longer-armed and tougher each level. */
export function heliStats(level = S.depot.upgrades.heli) {
  const l = Math.max(1, level) - 1;
  return {
    range: 2.4 + 0.2 * l,
    rate: rule("heliRate") * ipow(1.12, l),
    damage: rule("heliDamage") * ipow(1.5, l),
    ammo: rule("heliAmmo") + HELI_AMMO_UP * l,
    maxHp: rule("heliHp") + HELI_HP_UP * l,
  };
}

export function newHeli(): Heli {
  const p = padSpot();
  return {
    state: "home",
    x: p.x,
    y: p.y,
    angle: -Math.PI / 2,
    alt: 0,
    ammo: 0,
    fuel: 0,
    hp: heliStats(1).maxHp,
    rearm: 0,
    rearmMax: 1,
    along: 0,
    cooldown: 0,
    kick: 0,
  };
}

/** In the air (gunners can reach it). */
export const flying = (h: Heli | null): boolean =>
  !!h && (h.state === "up" || h.state === "out" || h.state === "back") && h.alt > 0.3;

/** Where it is, up in the air: shots leave from and land on this point. */
export const heliAir = (h: Heli): Point => ({ x: h.x, y: h.y - HELI_HEIGHT * h.alt });

/** The pad's helipad level is being built for the first time (no helicopter yet). */
const padBuilding = (): boolean => S.depot.job?.branch === "heli" && !S.depot.upgrades.heli;

/** Ready on its yard and rearmed (whether or not the coins are there). */
export const heliReady = (): boolean =>
  S.phase === "play" && !!S.heli && S.heli.state === "home" && S.heli.rearm <= 0;
/** Ready, and the coins for a launch are there. */
export const canLaunch = (): boolean => heliReady() && S.coins >= rule("heliLaunch");
export const canRebuildHeli = (): boolean =>
  S.phase === "play" && S.heli?.state === "down" && S.coins >= rule("heliRebuild");

/** Sends it off, or (shot down) pays for a new one. One action, so the log needs one code. */
export function launchHeli(): boolean {
  const h = S.heli!;
  if (canRebuildHeli()) {
    S.coins -= rule("heliRebuild");
    S.depot.spent += rule("heliRebuild");
    Object.assign(h, newHeli(), { rearm: HELI_BUILD_TIME, rearmMax: HELI_BUILD_TIME });
    emit("changed");
    return true;
  }
  if (!canLaunch() || padBuilding()) return false;
  S.coins -= rule("heliLaunch"); // every flight costs
  S.depot.spent += rule("heliLaunch");
  const st = heliStats();
  h.state = "up";
  h.ammo = st.ammo;
  h.fuel = rule("heliFuel");
  h.along = nearestRoad(h);
  emit("heliUp");
  emit("changed");
  return true;
}

/** The road index nearest a point: where its patrol joins the road. */
function nearestRoad(p: Point): number {
  let best = 0;
  let bd = Infinity;
  S.road.forEach((c, i) => {
    const d = hypot(c.x - p.x, c.y - p.y);
    if (d < bd) [bd, best] = [d, i];
  });
  return best;
}

/** The boss nearest it, if any is on the map. */
function bossNear(h: Heli): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of S.enemies) {
    if (e.type !== "boss" || e.hp <= 0 || e.gone) continue;
    const d = hypot(e.x - h.x, e.y - h.y);
    if (d < bd) [bd, best] = [d, e];
  }
  return best;
}

/** What it shoots: the boss when in reach, else the enemy in reach closest to the house. */
function targetIn(h: Heli, range: number, boss: Enemy | null): Enemy | null {
  if (boss && hypot(boss.x - h.x, boss.y - h.y) < range) return boss;
  let best: Enemy | null = null;
  for (const e of S.enemies)
    if (e.hp > 0 && hypot(e.x - h.x, e.y - h.y) < range && (!best || e.remaining < best.remaining)) best = e;
  return best;
}

/** Turns toward `face` and moves toward `goal` (stopping `stop` short of it); true once there. */
function flyTo(h: Heli, goal: Point, face: Point, dt: number, stop = 0): boolean {
  const want = atan2(face.y - h.y, face.x - h.x);
  const diff = ((want - h.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  h.angle += diff * Math.min(1, dt * 5);
  const dx = goal.x - h.x;
  const dy = goal.y - h.y;
  const d = hypot(dx, dy);
  const go = Math.min(rule("heliSpeed") * dt, d - stop);
  if (go <= 1e-6) return true;
  h.x += (dx / d) * go;
  h.y += (dy / d) * go;
  return d - go <= stop + 1e-6;
}

export function tickHeli(dt: number): void {
  const h = S.heli;
  if (!h) return;
  h.cooldown = Math.max(0, h.cooldown - dt);
  h.kick = Math.max(0, h.kick - dt * 7);
  switch (h.state) {
    case "home":
      if (h.rearm <= 0) return;
      h.rearm = Math.max(0, h.rearm - dt);
      if (h.rearm <= 0) emit("changed"); // ready: the Launch button lights up
      return;
    case "down":
      return;
    case "up":
      h.alt = Math.min(1, h.alt + dt / HELI_LIFT);
      if (h.alt >= 1) h.state = "out";
      return;
    case "out": {
      h.fuel -= dt;
      if (h.ammo <= 0 || h.fuel <= 0) {
        h.state = "back";
        emit("changed");
        return;
      }
      const st = heliStats();
      const boss = bossNear(h);
      const target = targetIn(h, st.range, boss);
      if (boss) {
        // homes in on the boss and hovers just short of it, guns on it
        flyTo(h, boss, boss, dt, st.range * 0.5);
      } else {
        // up the road, holding where something is in reach; on to the road's end at most
        const at = roadPos(h.along);
        const there = hypot(at.x - h.x, at.y - h.y) < 0.6;
        if (there && !target) h.along = Math.min(S.drawnLength, h.along + rule("heliSpeed") * dt);
        flyTo(h, at, target ?? at, dt);
      }
      if (target && h.cooldown <= 0) {
        h.cooldown = 1 / st.rate;
        h.ammo--;
        h.kick = 1;
        const from = heliAir(h);
        S.bullets.push({
          x: from.x, y: from.y, px: from.x, py: from.y, speed: 14, color: HELI_COLOR, done: false,
          target, damage: st.damage,
        });
        emit("fire", "heli");
      }
      return;
    }
    case "back": {
      const pad = padSpot();
      if (!flyTo(h, pad, pad, dt)) return;
      h.alt = Math.max(0, h.alt - dt / HELI_LIFT);
      if (h.alt > 0) return;
      // landed: patched up and rearming
      h.state = "home";
      h.hp = heliStats().maxHp;
      h.rearm = h.rearmMax = HELI_REARM;
      emit("changed");
    }
  }
}

/** A gunner's shot lands on it; at 0 it comes down where it is. */
export function hitHeli(h: Heli, damage: number): void {
  if (!flying(h)) return;
  const lost = Math.min(h.hp, damage);
  h.hp -= lost;
  const p = heliAir(h);
  spark(p.x, p.y, HELI_COLOR);
  emit("hurt", p.x, p.y, 0.3, lost, h);
  if (h.hp > 0) return;
  shards(h.x, h.y, HELI_COLOR, 10, 1.5);
  ring(h.x, h.y, 0.2, 1.1, HELI_COLOR, 0.5);
  h.state = "down";
  h.alt = 0;
  emit("towerBroken");
  emit("banner", "Helicopter down", "build a new one from the house");
  emit("changed");
}

/** A new Helipad level: the first builds the helicopter; later ones make it tougher at once. */
export function helipadBuilt(): void {
  if (!S.heli) S.heli = newHeli();
  else if (S.heli.state !== "down") S.heli.hp += HELI_HP_UP;
}
