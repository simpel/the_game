import { PALETTE } from "../config/palette";
import {
  GATE_HP_UP,
  HEAL_COST,
  HEALTH_UP,
  REPAIR_PER_COIN,
  UPGRADE_GROWTH,
  WALL_PER_LEVEL,
} from "../config/balance";
import { emit } from "../core/events";
import { S } from "../core/state";
import type { Branch, Tower, Upgradable } from "../core/types";
import { upgradeTime } from "./branches";
import { TOWERS } from "./index";
import { ipow } from "../core/dmath";
import { helipadBuilt } from "../sim/heli";
import { HELIPAD_COST } from "../config/balance";

const level = (t: Upgradable, b: Branch): number =>
  (t.upgrades as Record<Branch, number>)[b];

/**
 * An upgrade's price: the tower's own cost (the house counts as 2) × UPGRADE_GROWTH per level that branch already has,
 * rounded up (Dot 2·4·6·10·17…). Each branch climbs on its own: buying Velocity never moves the price of Power.
 */
export const upgradeCost = (t: Upgradable, b: Branch): number =>
  wallRebuild(t, b)
    ? level(t, b)
    : t.kind === "depot" && b === "heli" && !level(t, b)
      ? HELIPAD_COST // the pad and its helicopter: a set price, then it climbs like any upgrade
      : Math.ceil(
        (t.kind === "depot" ? 2 : TOWERS[t.type].cost) *
          ipow(UPGRADE_GROWTH, level(t, b)),
      );

/** The house's wall is torn down (every step lost): the next Walls buy builds it up again at its level, for that level's price. */
export const wallTorn = (): boolean =>
  S.depot.upgrades.walls > 0 && S.wall <= 0;
const wallRebuild = (t: Upgradable, b: Branch): boolean =>
  t.kind === "depot" && b === "walls" && wallTorn();

/** No branch has a ceiling: the climbing price (UPGRADE_GROWTH per level) is the only limit. */
function canUpgrade(t: Upgradable, b: Branch): boolean {
  return !t.job && S.coins >= upgradeCost(t, b);
}

export function startUpgrade(t: Upgradable, b: Branch): boolean {
  if (!canUpgrade(t, b)) return false;
  const cost = upgradeCost(t, b);
  S.coins -= cost;
  t.spent += cost;
  if (b === "guard") S.worth.missiles.coins += cost;
  else if (t.kind === "tower" && TOWERS[t.type].shoots) S.worth.towers.coins += cost;
  const d = upgradeTime(t.level);
  t.job = { branch: b, left: d, duration: d, rebuild: wallRebuild(t, b) };
  emit("changed");
  return true;
}

/** Each health upgrade this run costs a coin more than the last (2, 3, 4…): leaks stay a real cost. */
export const healCost = (): number => HEAL_COST + S.heals;
/** The house's health upgrade has no ceiling: it can always be bought, coins allowing. */
export const canHeal = (): boolean =>
  S.phase === "play" && S.coins >= healCost();

/** Repairing a tower: back to full health (never past it), a coin per REPAIR_PER_COIN missing. Free at full: not offered. */
export const repairCost = (t: Tower): number =>
  Math.ceil(Math.max(0, t.maxHp - t.hp) / REPAIR_PER_COIN);
export const canRepair = (t: Tower): boolean =>
  S.phase === "play" &&
  !(t.job && (t.job.rebuild || gateTorn(t))) &&
  t.hp < t.maxHp &&
  S.coins >= repairCost(t);

/** A gate torn down (every step lost): its repair is a Rebuild, the wall rising step by step like the house wall's. */
export const gateTorn = (t: Tower): boolean => t.type === "gate" && t.hp <= 0;

export function repairTower(t: Tower): boolean {
  if (!canRepair(t)) return false;
  const cost = repairCost(t);
  S.coins -= cost;
  t.spent += cost;
  if (gateTorn(t)) {
    // built up again over time: each step stands (and blocks) as the wall reaches it, see tickUpgrade
    const d = upgradeTime(t.level);
    t.job = {
      branch: "armor",
      left: d,
      duration: d,
      rebuild: true,
      restored: 0,
    };
    emit("changed");
    return true;
  }
  t.hp = t.maxHp;
  t.jam = 0;
  S.effects.push({
    kind: "ring",
    x: t.x,
    y: t.y,
    r0: 0.3,
    r1: 0.9,
    color: PALETTE.goalReady,
    t: 0,
    life: 0.5,
  });
  emit("healed");
  emit("changed");
  return true;
}

export function healDepot(): boolean {
  if (!canHeal()) return false;
  S.coins -= healCost();
  S.heals++;
  S.lives += HEALTH_UP; // no ceiling: past the start it is a stronger house, not a healed one
  S.effects.push({
    kind: "ring",
    x: 0,
    y: 0,
    r0: 0.4,
    r1: 1.3,
    color: PALETTE.goalReady,
    t: 0,
    life: 0.5,
  });
  emit("healed");
  emit("changed");
  return true;
}

/** Advances an upgrade in progress; applies it when done. */
export function tickUpgrade(t: Upgradable, dt: number): void {
  if (!t.job) return;
  t.job.left -= dt;
  if (t.kind === "tower" && t.job.rebuild) {
    // a gate rising again: a step of health back each time the wall reaches it (hits on the way still count)
    const job = t.job;
    const due = Math.min(
      t.maxHp,
      Math.floor(((job.duration - job.left) / job.duration) * t.maxHp + 1e-9),
    );
    while ((job.restored ?? 0) < due) {
      job.restored = (job.restored ?? 0) + 1;
      t.hp = Math.min(t.maxHp, t.hp + 1);
    }
  }
  if (t.job.left > 0) return;
  const { branch: b, rebuild } = t.job;
  t.job = null;
  t.born = S.clock;
  if (rebuild && t.kind === "tower") {
    // the gate stands again: the steps it got back, rising (diggers that hit it meanwhile keep their dents)
  } else if (rebuild) {
    S.wall = S.wallMax; // the torn-down wall stands again, at the same level
  } else {
    (t.upgrades as Record<Branch, number>)[b]++;
    t.level++;
    if (b === "armor" && t.kind === "tower") {
      // a stronger gate: more health, and the new part comes whole
      t.maxHp += GATE_HP_UP;
      t.hp += GATE_HP_UP;
    }
    if (b === "heli") helipadBuilt();
    if (b === "walls") {
      // a stronger wall, rebuilt whole
      S.wallMax += WALL_PER_LEVEL;
      S.wall = S.wallMax;
    }
  }
  const color = t.kind === "depot" ? PALETTE.ink : TOWERS[t.type].color;
  S.effects.push({
    kind: "ring",
    x: t.x,
    y: t.y,
    r0: 0.3,
    r1: 0.8,
    color,
    t: 0,
    life: 0.4,
  });
  emit("upgradeDone");
  emit("changed");
}
