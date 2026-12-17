import { GATE_HP, TOWER_HP } from "../config/balance";
import { emit } from "../core/events";
import { S } from "../core/state";
import type { Tower, TowerType } from "../core/types";
import { key } from "../core/util";
import { rerouteAround } from "../enemies/digger/tunnels";
import { refreshBuildSpots } from "../world/buildSpots";
import { sealsRoad } from "../world/road";
import { gateSpot } from "./gate";
import { TOWERS } from "./index";

export const canAfford = (type: TowerType): boolean =>
  S.coins >= TOWERS[type].cost;

/** Buys a tower from the tray and puts it on (x, y). Refused without the coins, or where it would leave the active dig no way through. */
export function placeTower(
  x: number,
  y: number,
  type: TowerType,
): Tower | null {
  const k = key(x, y);
  if (S.phase !== "play" || !canAfford(type) || !fits(type, x, y)) return null;
  const cost = TOWERS[type].cost;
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
    spent: cost,
    angle: -Math.PI / 2,
    born: S.clock,
    job: null,
    jam: 0,
    hp,
    maxHp: hp,
  };
  S.towers.push(t);
  S.towerAt.set(k, t);
  S.coins -= cost;
  S.stats.placed[type] = (S.stats.placed[type] ?? 0) + 1;
  refreshBuildSpots();
  emit("placed");
  emit("changed");
  return t;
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
