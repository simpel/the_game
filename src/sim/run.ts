// A run without any screen: a fresh game and one fixed step. The app and the verifier (src/server) both
// drive the game through these, so a replay is the same game the player saw.
import { START_ROAD, STEP } from "../config/balance";
import { resetState, roadLength, S } from "../core/state";
import type { Tune } from "../core/tune";
import { placeStartingDot } from "../towers/placement";
import { refreshBuildSpots } from "../world/buildSpots";
import { growRoad } from "../world/road";
import { step } from "./update";
import { planWave } from "./waves";

export function newRun(seed?: number, tune?: Tune): void {
  resetState(seed, tune);
  growRoad(START_ROAD);
  refreshBuildSpots();
  placeStartingDot(); // every run starts with one free Dot by the road
  S.next = planWave(1);
  S.drawnLength = roadLength(); // the starting road is there from the start (it waits behind the start screen)
}

/** One `STEP` of game time. Fast mode runs more of them per frame; nothing else changes. */
export function simStep(): void {
  step(STEP);
  S.tick++;
}
