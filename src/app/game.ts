// The app shell: new game, game over, the frame loop, and the dev console handle.
import { ChevronLeft, createIcons } from 'lucide';
import { START_ROAD } from '../config/tuning';
import { emit, on } from '../core/events';
import { resetState, roadLength, S } from '../core/state';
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
import { cam, fitCamera, tickCamera, toScreen } from '../render/camera';
import { draw } from '../render/draw';
import { planWave, sendWave, startWave } from '../sim/waves';
import { step, tickAlways } from '../sim/update';
import { placeTower } from '../towers/placement';
import { startUpgrade } from '../towers/upgrades';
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
import { refreshBuildSpots } from '../world/buildSpots';
import { growRoad } from '../world/road';

export function newGame(): void {
  resetState();
  growRoad(START_ROAD);
  refreshBuildSpots();
  S.next = planWave(1);
  Object.assign(view, { pick: null, drag: null, edit: false, focus: null });
  closePopover();
  closeMenus();
  Overlay.close('over');
  fitCamera(true);
  resetTray();
  resetCounts();
  emit('changed');
}

function gameOver(): void {
  if (S.phase === 'over') return;
  S.phase = 'over';
  closePopover();
  closeMenus();
  record.submit(roadLength());
  S.stats.secs = Math.round(S.time);
  $('big').textContent = roadLength();
  $('overBest').textContent = `your best ${record.best}`;
  Overlay.open('over');
  emit('changed');
  // dev-assisted runs are not posted
  if (!S.devUsed) void submitRun(roadLength(), S.wave, S.stats);
}

/** The simulation holds still while the player is choosing, dragging or reading. */
const frozen = (): boolean =>
  S.paused || Overlay.isOpen('start') || Overlay.isOpen('acct') || Overlay.isOpen('leave') || !!view.drag?.moving || !!view.pick;

let last = performance.now();
function frame(now: number): void {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
  positionPopover();
  requestAnimationFrame(frame);
}

/** One frame of everything but drawing (scripted tests call this directly). */
function update(dt: number): void {
  tickCamera(dt);
  tickAlways(dt);
  tickHud();
  // fast forward runs the simulation twice per frame, so each step stays small and stable
  if (!frozen() || S.phase === 'over') for (let i = 0; i < S.speed; i++) step(dt);
}

export function start(): void {
  Overlay.init();
  createIcons({ icons: { ChevronLeft } });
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
  Overlay.open('start');
  requestAnimationFrame(frame);
  initOnline();
  bindAccount(); // works offline too: the profile shows this device's history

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
      place: placeTower,
      startUpgrade,
      startWave,
      sendWave,
      planWave,
      update,
      enterEdit,
      overview,
      toScreen,
      planDig,
      threatMap,
      gameOver,
      newGame,
      Overlay,
    };
}
