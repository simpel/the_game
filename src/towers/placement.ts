import { GATE_HP, TOWER_HP } from "../config/balance";
import { emit } from "../core/events";
import { towerNum } from "../core/numbers";
import { S } from "../core/state";
import type { Tower, TowerType } from "../core/types";
import { key } from "../core/util";
import { rerouteAround } from "../enemies/digger/tunnels";
import { refreshBuildSpots } from "../world/buildSpots";
import { sealsRoad } from "../world/road";
import { gateSpot } from "./gate";
import { TOWERS } from "./index";
import { unlocked } from "./unlocks";

export const canAfford = (type: TowerType): boolean =>
  S.coins >= towerNum(type, "cost");

/** Buys a tower from the tray and puts it on (x, y). Refused before its type is unlocked, without the coins, or where it would leave the active dig no way through. */
export function placeTower(
  x: number,
  y: number,
  type: TowerType,
): Tower | null {
  if (S.phase !== "play" || !unlocked(type) || !canAfford(type) || !fits(type, x, y)) return null;
  const cost = towerNum(type, "cost");
  const t = addTower(type, x, y, cost);
  S.coins -= cost;
  S.stats.placed[type] = (S.stats.placed[type] ?? 0) + 1;
  refreshBuildSpots();
  emit("placed");
  emit("changed");
  return t;
}

/** Puts a new level-1 tower on (x, y), `spent` paid for it (what selling gives half of back). */
function addTower(type: TowerType, x: number, y: number, spent: number): Tower {
  const hp = type === "gate" ? GATE_HP : TOWER_HP;
  const t: Tower = {
    kind: "tower",
    type,
    x,
    y,
    cooldown: 0,
    cooldownMax: 1,
    kick: 0,
    level: 1,
    upgrades: { reach: 0, power: 0, speed: 0, armor: 0, guns: 0 },
    spent,
    angle: -Math.PI / 2,
    born: S.clock,
    job: null,
    jam: 0,
    hp,
    maxHp: hp,
  };
  if (TOWERS[type].shoots) S.worth.towers.coins += towerNum(type, "cost"); // the free starting Dot at its price too
  S.towers.push(t);
  S.towerAt.set(key(x, y), t);
  return t;
}

/**
 * Every run starts with one free Dot beside the road, about halfway along it: the cell next to the road nearest
 * its middle that is a build spot. No randomness, so a replay starts the same. Free, so selling it gives nothing.
 */
export function placeStartingDot(): void {
  const road = S.road;
  const mid = Math.floor(road.length / 2);
  const order = road.map((_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
  for (const i of order) {
    const c = road[i];
    const n = road[i + 1] ?? road[i - 1];
    if (!n) continue;
    const [dx, dy] = [n.x - c.x, n.y - c.y];
    for (const [sx, sy] of [[-dy, dx], [dy, -dx]]) {
      const x = c.x + sx;
      const y = c.y + sy;
      if (!S.buildSpots.has(key(x, y)) || sealsRoad(key(x, y))) continue;
      addTower("gun", x, y, 0);
      refreshBuildSpots();
      return;
    }
  }
}

/**
 * Whether a tower of this type may stand on (x, y): a gate only on a dug tunnel cell, the rest where the dig
 * allows and not where it would shut the road's end in (the road must always be able to grow).
 */
const fits = (
  type: TowerType,
  x: number,
  y: number,
  moving?: Tower,
): boolean =>
  type === "gate"
    ? gateSpot(x, y, moving)
    : !sealsRoad(key(x, y)) && rerouteAround(key(x, y));

export function moveTower(t: Tower, x: number, y: number): boolean {
  const k = key(x, y);
  if (!fits(t.type, x, y, t)) return false;
  S.towerAt.delete(key(t.x, t.y));
  t.x = x;
  t.y = y;
  t.born = S.clock;
  S.towerAt.set(k, t);
  refreshBuildSpots();
  emit("placed");
  return true;
}

/** Half of everything paid for a tower: what removing it gives back. */
export const refund = (t: Tower): number => Math.floor(t.spent / 2);

/** Sells a tower: half of what it cost, upgrades included, comes back. */
export function removeTower(t: Tower): void {
  S.towers = S.towers.filter((o) => o !== t);
  S.towerAt.delete(key(t.x, t.y));
  S.coins += refund(t);
  refreshBuildSpots();
  emit("removed");
  emit("changed");
}
