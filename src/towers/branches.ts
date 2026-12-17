import { GATE_HP_UP, WALL_PER_LEVEL } from "../config/balance";
import type { Branch, DepotBranch, TowerBranch } from "../core/types";

export const TOWER_BRANCHES: TowerBranch[] = ["reach", "power", "speed"];
/** A gate grows stronger (more health) or gets guns that shoot along its tunnel. */
export const GATE_BRANCHES: TowerBranch[] = ["armor", "guns"];
export const DEPOT_BRANCHES: DepotBranch[] = ["walls", "guard", "field", "heli"];
/** Upgrades have no ceiling (each costs more than the last); drawings stop growing past this level, so a deep
 *  tower stays a tower and not a skyscraper. */
export const SHOWN_MAX = 5;
/** A branch level as drawn. */
export const shown = (level: number): number => Math.min(level, SHOWN_MAX);

/** Upgrades take time; a tower holds fire meanwhile. */
export const upgradeTime = (level: number): number => 2 + level * 0.6;

/** Button text: [name, what the next level gives (first level, later levels)]. */
export const BRANCH_TEXT: Record<
  Branch,
  { name: string; next: string | [first: string, later: string] }
> = {
  reach: { name: "Reach", next: "+16% range" },
  power: { name: "Power", next: "+55% dmg" },
  speed: { name: "Velocity", next: "+30% rate" },
  armor: { name: "Armor", next: `+${GATE_HP_UP} health` },
  guns: { name: "Guns", next: ["+guns", "+gun power"] },
  walls: { name: "Walls", next: `+${WALL_PER_LEVEL} wall` },
  guard: { name: "Missiles", next: ["+missiles", "+missile power"] },
  field: { name: "Slow", next: ["slow zone", "+zone size"] },
  heli: { name: "Helipad", next: ["helicopter", "+heli power"] },
};
