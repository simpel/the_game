// The game in the browser: new game, game over, the frame loop, and the dev console handle. Loaded after the page
// has hydrated (game/Stage.tsx); the screens over it are routes, and `ui` (app/bridge) says which one is showing.
import { STEP } from '../config/tuning';
import { emit, on } from '../core/events';
import { roadLength, S } from '../core/state';
import { record } from '../core/storage';
import { clamp } from '../core/util';
import { planDig, threatMap } from '../enemies/digger/tunnels';
import { baseHp, spawnAtEntry, spawnEnemy } from '../enemies/spawn';
import { bindDrag } from '../input/drag';
import { bindKeyboard } from '../input/keyboard';
import { enterEdit, overview } from '../input/modes';
import { bindPointer } from '../input/pointer';
import { bindAudio } from '../audio';
import { submitRun } from '../online/client';
import { currentTune } from '../online/tune';
import { bindHudEvents, closeMenus } from '../ui/hud';
import { tickClock } from '../ui/timeMenu';
import { bridge, ui } from './bridge';
import { tickTutorial, tutorialActive } from '../ui/onboarding';
import { cam, fitCamera, tickCamera, toScreen } from '../render/camera';
import { draw } from '../render/draw';
import { newRun, simStep } from '../sim/run';
import * as act from '../sim/log';
import { planWave, startWave } from '../sim/waves';
import { tickAlways } from '../sim/update';
import { SIM_VERSION } from '../sim/version';
import { resetCounts } from '../ui/motion';
import { closePopover, positionPopover } from '../ui/popover';
import { view } from '../ui/view';
import { standAt } from '../towers/gate';

export function newGame(): void {
  newRun(undefined, currentTune());
  Object.assign(view, { pick: null, drag: null, edit: false, focus: null });
  closePopover();
  closeMenus();
  fitCamera(true);
  resetCounts();
  emit('changed');
}

let shown: object | null = null;
function gameOver(): void {
  if (shown === S) return;
  shown = S;
  if (S.phase !== 'over') {
    // the dev handle ends a run by hand; the sim sets these itself when the house falls
    S.phase = 'over';
    S.stats.secs = Math.round(S.time);
  }
  closePopover();
  closeMenus();
  record.submit(roadLength());
  emit('changed'); // the game-over screen (game/Stage) shows itself
  // dev-assisted runs are not posted
  if (!S.devUsed) void submitRun(roadLength(), S.wave, S.stats, { seed: S.seed, sim: SIM_VERSION, ticks: S.tick, log: S.log, tune: S.tune.id });
}

/** The simulation holds still while the player is choosing, dragging or reading: any screen but the game itself. */
const frozen = (): boolean => S.paused || ui.path !== '/play' || ui.leave || tutorialActive() || !!view.drag?.moving;

let last = performance.now();
function frame(now: number): void {
  const dt = clamp((now - last) / 1000, 0, 0.25);
  last = now;
  update(dt);
  draw();
  positionPopover();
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
  tickTutorial(dt); // the tutorial's upgrades build while the rest holds still
  if (frozen() && S.phase !== 'over') return void (owed = 0);
  owed = Math.min(owed + dt, 0.25); // a long stall (tab in the background) doesn't fast-forward the game
  while (owed >= STEP) {
    owed -= STEP;
    for (let i = 0; i < S.speed; i++) simStep();
  }
}

let started = false;
/** Starts the game once (the canvas is already in the page); `keys` are the keyboard's ways out to the routes. */
export function start(keys: { play: () => void }): void {
  if (started) return;
  started = true;
  on('gameOver', gameOver);
  bindHudEvents();
  bindAudio();
  bindPointer();
  bindDrag();
  bindKeyboard({ newGame, play: keys.play });
  bridge.newGame = newGame;
  newGame();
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
      planDig,
      standAt,
      threatMap,
      gameOver,
      newGame,
    };
}
