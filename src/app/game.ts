// The game in the browser: new game, game over, the frame loop, and the dev console handle. Loaded after the page
// has hydrated (game/Stage.tsx); the screens over it are routes, and `ui` (app/bridge) says which one is showing.
import { STEP } from "../config/balance";
import { emit, on } from "../core/events";
import { roadLength, S } from "../core/state";
import { record } from "../core/storage";
import { clamp } from "../core/util";
import { planDig, threatMap } from "../enemies/digger/tunnels";
import { baseHp, spawnAtEntry, spawnEnemy } from "../enemies/spawn";
import { bindKeyboard } from "../input/keyboard";
import { enterEdit, overview } from "../input/modes";
import { bindPointer } from "../input/pointer";
import { bindAudio } from "../audio";
import { track } from "../online/analytics";
import { submitRun } from "../online/client";
import type { Challenge } from "../online/challenge";
import { live, playable, playIn } from "../online/live";
import { currentTune } from "../online/tune";
import { bindHudEvents, closeMenus, menus } from "../ui/hud";
import { setMode, tickClock, tickCoin } from "../ui/timeMenu";
import { device } from "../platform/device";
import { bridge, ui } from "./bridge";
import { tutorialHolds } from "../ui/onboarding";
import { cam, fitCamera, tickCamera, toScreen, toWorld } from "../render/camera";
import { lens } from "../render/canvas";
import { draw } from "../render/draw";
import { newRun, simStep } from "../sim/run";
import * as act from "../sim/log";
import { planWave, startWave } from "../sim/waves";
import { tickAlways } from "../sim/update";
import { SIM_VERSION } from "../sim/version";
import { closePopover, positionPopover } from "../ui/popover";
import { view } from "../ui/view";
import { standAt } from "../towers/gate";

/**
 * The run last counted as started (online/analytics.ts): each run once, when the game screen first shows it. Not in its
 * first moment: ending a game makes the next map just before the screen changes to the menu.
 */
let counted: object | null = null;
export const mode = (): string => live.challenge?.kind ?? "own map";
function countStart(): void {
  if (counted === S || ui.path !== "/play" || S.phase !== "play" || S.clock < 0.5) return;
  counted = S;
  track("game-started", { mode: mode() });
}
const countEnd = (reason: "lost" | "quit"): void =>
  track("game-ended", { mode: mode(), reason, wave: S.wave, road: roadLength(), seconds: Math.round(S.time) });

/** A fresh map: `challenge`'s, or one of the player's own. */
export function newGame(challenge?: Challenge): void {
  if (S && counted === S && S.phase === "play") countEnd("quit");
  if (challenge) newRun(challenge.seed, challenge.tune);
  else newRun(undefined, currentTune());
  bridge.challenge = null;
  playIn(challenge ?? null);
  Object.assign(view, { pick: null, spot: null, edit: false, focus: null });
  closePopover();
  closeMenus();
  fitCamera(true);
  emit("changed");
}

/** After game over: the same challenge again while it is open, else a new map. */
export function again(): void {
  const c = live.challenge;
  newGame(c && playable(c) ? c : undefined);
}

let shown: object | null = null;
function gameOver(): void {
  if (shown === S) return;
  shown = S;
  if (S.phase !== "over") {
    // the dev handle ends a run by hand; the sim sets these itself when the house falls
    S.phase = "over";
    S.stats.secs = Math.round(S.time);
  }
  countEnd("lost");
  closePopover();
  closeMenus();
  record.submit(roadLength());
  emit("changed"); // the game-over screen (game/Stage) shows itself
  // dev-assisted runs are not posted
  if (!S.devUsed)
    void submitRun(roadLength(), S.wave, S.stats, {
      seed: S.seed,
      sim: SIM_VERSION,
      ticks: S.tick,
      log: S.log,
      tune: S.tune.id,
      challenge: live.challenge?.id,
    });
}

/** The simulation holds still while the player is reading: any screen but the game itself. */
const frozen = (): boolean =>
  S.paused ||
  ui.path !== "/play" ||
  ui.leave ||
  tutorialHolds();

let last = performance.now();
let drawn = false;
function frame(now: number): void {
  const dt = clamp((now - last) / 1000, 0, 0.25);
  last = now;
  update(dt);
  draw();
  positionPopover();
  if (!drawn) device.updates?.started();
  drawn = true;
  requestAnimationFrame(frame);
}

/**
 * One frame of everything but drawing (scripted tests call this directly). The game itself moves in fixed
 * steps (`STEP`), as many as the frame's time holds, so every device and the verifier play the same steps;
 * fast forward runs twice as many.
 */
let owed = 0;
function update(dt: number): void {
  tickCamera(dt);
  tickAlways(dt);
  tickClock();
  tickCoin();
  countStart();
  if (frozen() && S.phase !== "over") return void (owed = 0);
  owed = Math.min(owed + dt, 0.25); // a long stall (tab in the background) doesn't fast-forward the game
  while (owed >= STEP) {
    owed -= STEP;
    for (let i = 0; i < S.speed; i++) simStep();
  }
}

/** Back while playing: closes the open menu, leaves edit, then asks about leaving (the pause dialog). */
function stepBack(): boolean {
  if (S.phase !== "play") return false;
  if (menus.open) closeMenus();
  else if (view.pick || view.spot) closePopover();
  else if (view.edit) overview();
  else {
    ui.leave = true;
    emit("changed");
  }
  return true;
}

let started = false;
/** Starts the game once (the canvas is already in the page); `keys` are the keyboard's ways out to the routes. */
export function start(keys: { play: () => void }): void {
  if (started) return;
  started = true;
  on("gameOver", gameOver);
  bindHudEvents();
  bindAudio();
  bindPointer();
  bindKeyboard({ newGame: again, play: keys.play });
  bridge.newGame = newGame;
  bridge.back = stepBack;
  bridge.pause = () => {
    if (ui.path === "/play" && !ui.leave) setMode("pause");
  };
  newGame(bridge.challenge ?? undefined);
  requestAnimationFrame(frame);

  // console / test handle (dev only): window.game.S, window.game.spawn('digger'), …
  if (import.meta.env.DEV)
    (window as unknown as { game: unknown }).game = {
      get S() {
        return S;
      },
      cam,
      view,
      spawn: spawnAtEntry,
      spawnEnemy,
      baseHp,
      // logged like the player's own, so a scripted run still replays
      place: act.place,
      startUpgrade: act.upgrade,
      act,
      startWave,
      sendWave: act.nextWave,
      simStep,
      planWave,
      update,
      enterEdit,
      overview,
      toScreen,
      toWorld,
      lens,
      planDig,
      standAt,
      threatMap,
      gameOver,
      newGame,
    };
}
