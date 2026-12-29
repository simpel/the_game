// Towers as power-ups: a run starts with only the Dot open. Each other tower is unlocked once per run, for coins, from
// the build menu, at any time and in any order; then it is built at its usual price. The gate needs no unlock: it
// comes with the first dug tunnel.
import { emit } from "../core/events";
import { towerNum } from "../core/numbers";
import { S } from "../core/state";
import type { TowerType } from "../core/types";

/** Bought this run, or open from the start. */
export const unlocked = (type: TowerType): boolean =>
  !towerNum(type, "unlock") || S.unlocked.has(type);

export const canUnlock = (type: TowerType): boolean =>
  S.phase === "play" && !unlocked(type) && S.coins >= towerNum(type, "unlock");

/** Buys the right to build this tower for the rest of the run. */
export function unlockTower(type: TowerType): boolean {
  if (!canUnlock(type)) return false;
  S.coins -= towerNum(type, "unlock");
  S.unlocked.add(type);
  emit("unlocked");
  emit("changed");
  return true;
}
