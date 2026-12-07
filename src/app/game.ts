// The app shell: new game, game over, the frame loop, and the dev console handle.
import { START_ROAD } from '../config/tuning';
import { emit, on } from '../core/events';
import { resetState, roadLength, S } from '../core/state';
import { record } from '../core/storage';
import { clamp } from '../core/util';
import { planDig, threatMap } from '../enemies/digger/tunnels';
import { baseHp, spawnAtEntry, spawnEnemy } from '../enemies/spawn';
import { bindDrag } from '../input/drag';
import { bindKeyboard } from '../input/keyboard';
import { enterEdit, overview, setMode } from '../input/modes';
import { bindPointer } from '../input/pointer';
import { bindAudio } from '../audio';
import { bindAccount } from '../online/account';
import { showBoard } from '../online/board';
import { initOnline, submitRun } from '../online/client';
import { cam, fitCamera, tickCamera, toScreen } from '../render/camera';
import { draw } from '../render/draw';
import { goalReached } from '../sim/progression';
import { step, tickAlways } from '../sim/update';
import { buyTower, placeTower } from '../towers/placement';
import { startUpgrade } from '../towers/upgrades';
import { $ } from '../ui/dom';
import { resetHud, tickHud } from '../ui/hud';
import { Overlay } from '../ui/overlay';
import { closePopover, positionPopover } from '../ui/popover';
import { openShop } from '../ui/shop';
import { resetTray } from '../ui/tray';
import { view } from '../ui/view';
import { refreshBuildSpots } from '../world/buildSpots';
import { growRoad } from '../world/road';

export function newGame(): void {
  resetState();
  growRoad(START_ROAD);
  refreshBuildSpots();
  Object.assign(view, { pick: null, drag: null, edit: false, mode: 'build', focus: null, shownGoal: 0 });
  closePopover();
  Overlay.close('over');
  Overlay.close('offer');
  fitCamera(true);
  resetTray();
  resetHud(roadLength());
  emit('changed');
}

function gameOver(): void {
  if (S.phase === 'over') return;
  S.phase = 'over';
  S.offer = null;
  closePopover();
  Overlay.close('offer');
  record.submit(roadLength());
  $('big').textContent = roadLength();
  $('overBest').textContent = 'best ' + record.best;
  Overlay.open('over');
  emit('changed');
  // dev-assisted runs are not posted
  (S.devUsed ? Promise.resolve() : submitRun(roadLength(), S.tier + 1)).then(showBoard);
}

/** The simulation holds still while the player is choosing, dragging or reading. */
const frozen = (): boolean =>
  S.paused || Overlay.isOpen('offer') || Overlay.isOpen('acct') || !!view.drag?.moving || !!view.pick;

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
  if (!frozen() || S.phase === 'over') step(dt);
}

export function start(): void {
  Overlay.init();
  on('gameOver', gameOver);
  bindAudio();
  bindPointer();
  bindDrag();
  bindKeyboard(newGame);
  $('again').onclick = newGame;
  $('fit').onclick = overview;
  newGame();
  requestAnimationFrame(frame);
  if (initOnline()) bindAccount();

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
      buyTower,
      startUpgrade,
      goalReached,
      update,
      openShop,
      enterEdit,
      overview,
      setMode,
      toScreen,
      planDig,
      threatMap,
      gameOver,
      newGame,
      Overlay,
    };
}
