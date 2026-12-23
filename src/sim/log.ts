// Player actions, applied and logged in one place. Every action that changes the game goes through here,
// so the log plus the seed replays the run step for step (src/server/replay.ts). The same checks run on
// the device and in the replay: an action the replay refuses means the log was not played.
import { SONIC_LEAD } from "../config/balance";
import { S } from "../core/state";
import type { Branch, Tower, TowerType, Upgradable } from "../core/types";
import { key } from "../core/util";
import { TOWERS } from "../towers";
import { moveTower, placeTower, removeTower } from "../towers/placement";
import { unlockTower } from "../towers/unlocks";
import { healDepot, repairTower, startUpgrade } from "../towers/upgrades";
import { launchHeli } from "./heli";
import { sonicBlast } from "./sonic";
import { sendWave } from "./waves";

/**
 * One action at a step: `[tick, code, ...args]`. Towers are named by their cell (one tower per cell);
 * (0, 0) is the house.
 * - `p` place x, y, type · `m` move fromX, fromY, x, y · `s` sell x, y
 * - `u` upgrade x, y, branch · `r` repair (the house: health) x, y · `b` sonic bomb, lead · `w` next wave
 * - `h` helicopter: launch it (or, shot down, build a new one) · `t` unlock a tower type
 */
export type Action =
  | [number, "p", number, number, TowerType]
  | [number, "m", number, number, number, number]
  | [number, "s", number, number]
  | [number, "u", number, number, Branch]
  | [number, "r", number, number]
  | [number, "b", number]
  | [number, "w"]
  | [number, "h"]
  | [number, "t", TowerType];

const log = (a: Action): void => void S.log.push(a);
const at = (x: number, y: number): Upgradable | null =>
  x === 0 && y === 0 ? S.depot : (S.towerAt.get(key(x, y)) ?? null);
const playing = (): boolean => S.phase === "play";

export function place(x: number, y: number, type: TowerType): Tower | null {
  // a gate goes on a dug tunnel cell (placeTower checks that); everything else on a build spot
  if (
    !playing() ||
    !TOWERS[type] ||
    (type !== "gate" && !S.buildSpots.ok(x, y))
  )
    return null;
  const t = placeTower(x, y, type);
  if (t) log([S.tick, "p", x, y, type]);
  return t;
}

/** Buys a tower type, so it can be built for the rest of the run. */
export function unlock(type: TowerType): boolean {
  if (!playing() || !Object.hasOwn(TOWERS, type) || !unlockTower(type)) return false;
  log([S.tick, "t", type]);
  return true;
}

function move(t: Tower, x: number, y: number): boolean {
  const { x: fx, y: fy } = t;
  if (
    !playing() ||
    (t.type !== "gate" && !S.buildSpots.ok(x, y)) ||
    !moveTower(t, x, y)
  )
    return false;
  log([S.tick, "m", fx, fy, x, y]);
  return true;
}

export function sell(t: Tower): boolean {
  if (!playing()) return false;
  removeTower(t);
  log([S.tick, "s", t.x, t.y]);
  return true;
}

export function upgrade(t: Upgradable, b: Branch): boolean {
  if (!playing() || !startUpgrade(t, b)) return false;
  log([
    S.tick,
    "u",
    t.kind === "depot" ? 0 : t.x,
    t.kind === "depot" ? 0 : t.y,
    b,
  ]);
  return true;
}

/** Repairs a tower, or buys the house more health. */
export function repair(t: Upgradable): boolean {
  if (!playing() || !(t.kind === "depot" ? healDepot() : repairTower(t)))
    return false;
  log([
    S.tick,
    "r",
    t.kind === "depot" ? 0 : t.x,
    t.kind === "depot" ? 0 : t.y,
  ]);
  return true;
}

/** The lead is game time before the wave leaves the house: one or two `SONIC_LEAD`s (normal or fast). */
export function sonic(lead: number): boolean {
  lead = Math.min(Math.max(lead, 0), SONIC_LEAD * 2);
  if (!playing() || !sonicBlast(lead)) return false;
  log([S.tick, "b", lead]);
  return true;
}

/** Launches the helicopter, or builds a new one when it was shot down. */
export function heli(): boolean {
  if (!playing() || !launchHeli()) return false;
  log([S.tick, "h"]);
  return true;
}

export function nextWave(): boolean {
  if (!playing()) return false;
  const before = S.wave;
  sendWave();
  if (S.wave === before) return false;
  log([S.tick, "w"]);
  return true;
}

/** Applies a logged action (the replay); false when the game refuses it. */
export function apply(a: Action): boolean {
  switch (a[1]) {
    case "p":
      return !!place(a[2], a[3], a[4]);
    case "m": {
      const t = at(a[2], a[3]);
      return t?.kind === "tower" && move(t, a[4], a[5]);
    }
    case "s": {
      const t = at(a[2], a[3]);
      return t?.kind === "tower" && sell(t);
    }
    case "u": {
      const t = at(a[2], a[3]);
      return !!t && upgrade(t, a[4]);
    }
    case "r": {
      const t = at(a[2], a[3]);
      return !!t && repair(t);
    }
    case "b":
      return typeof a[2] === "number" && sonic(a[2]);
    case "w":
      return nextWave();
    case "h":
      return heli();
    case "t":
      return unlock(a[2]);
    default:
      return false;
  }
}
