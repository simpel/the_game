// The app shell: new game, game over, the frame loop, and the dev console handle.
import { ChevronDown, ChevronLeft, createIcons } from 'lucide';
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
import { bindAccount } from '../online/account';
import { initOnline, submitRun } from '../online/client';
import { bindDev } from '../ui/devMenu';
import { initRouter } from './router';
import { currentTune } from '../online/tune';
import { cam, fitCamera, tickCamera, toScreen } from '../render/camera';
import { draw } from '../render/draw';
import { newRun, simStep } from '../sim/run';
import * as act from '../sim/log';
import { planWave, startWave } from '../sim/waves';
import { tickAlways } from '../sim/update';
import { SIM_VERSION } from '../sim/version';
import { $ } from '../ui/dom';
import { tickHud } from '../ui/hud';
import { resetCounts } from '../ui/motion';
import { Overlay } from '../ui/overlay';
import { closePopover, positionPopover } from '../ui/popover';
import { resetTray } from '../ui/tray';
import { closeMenus } from '../ui/dropMenu';
import { bindSettingsMenu } from '../ui/settingsMenu';
import { bindTimeMenu } from '../ui/timeMenu';
import { view } from '../ui/view';
import { standAt } from '../towers/gate';

export function newGame(): void {
  newRun(undefined, currentTune());
  Object.assign(view, { pick: null, drag: null, edit: false, focus: null });
  closePopover();
  closeMenus();
  Overlay.close('over');
  fitCamera(true);
  resetTray();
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
  $('big').textContent = roadLength();
  $('overBest').textContent = `your best ${record.best}`;
  Overlay.open('over');
  emit('changed');
  // dev-assisted runs are not posted
  if (!S.devUsed) void submitRun(roadLength(), S.wave, S.stats, { seed: S.seed, sim: SIM_VERSION, ticks: S.tick, log: S.log, tune: S.tune.id });
}

/** The simulation holds still while the player is choosing, dragging or reading. */
const frozen = (): boolean =>
  S.paused || Overlay.isOpen('start') || Overlay.isOpen('acct') || Overlay.isOpen('stats') || Overlay.isOpen('leave') || !!view.drag?.moving;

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
  tickHud();
  if (frozen() && S.phase !== 'over') return void (owed = 0);
  owed = Math.min(owed + dt, 0.25); // a long stall (tab in the background) doesn't fast-forward the game
  while (owed >= STEP) {
    owed -= STEP;
    for (let i = 0; i < S.speed; i++) simStep();
  }
}

export function start(): void {
  Overlay.init();
  createIcons({ icons: { ChevronLeft, ChevronDown } });
  on('gameOver', gameOver);
  bindAudio();
  bindPointer();
  bindDrag();
  bindKeyboard(newGame);
  bindTimeMenu();
  bindSettingsMenu();
  $('again').onclick = newGame;
  // leave a run: ask first, then a fresh map waits behind the menu
  $('leaveBtn').onclick = () => Overlay.open('leave');
  $('leaveNo').onclick = () => Overlay.close('leave');
  $('leaveYes').onclick = () => {
    Overlay.close('leave');
    newGame();
    Overlay.toMenu();
  };
  // every screen's top-left button: a fresh map waits behind the menu
  for (const b of document.querySelectorAll<HTMLElement>('.back'))
    b.onclick = () => {
      if (S.phase === 'over') newGame();
      Overlay.toMenu();
    };
  newGame();
  // the start scene: the fresh map waits, blurred, behind it
  $('startBest').textContent = record.best;
  $('playBtn').onclick = () => Overlay.close('start');
  $('aboutBtn').onclick = () => Overlay.open('about');
  Overlay.still(() => Overlay.open('start')); // the router may put another screen over it at once
  requestAnimationFrame(frame);
  initOnline();
  bindAccount(); // works offline too: the profile shows this device's history
  bindDev();
  initRouter(newGame); // the URL picks the first screen, then follows the screens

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
      Overlay,
    };
}
