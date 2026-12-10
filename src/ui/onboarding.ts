// The first-run tutorial, on a practice map: coins, placing the Dot, upgrading it and watching it build, the same
// for the house, then the waves. The sim holds still meanwhile (app/game.ts `frozen`), except that upgrades keep
// building (`tickTutorial`), so you see one happen. The practice map is thrown away afterwards and the first real
// run starts fresh: nothing in it reaches the board (it is marked dev-assisted). Shown once per device; Skip ends
// it. Seen is kept on the account (profiles.onboarded_at) for signed-in players, so they get it once on any device;
// a guest's device remembers it in localStorage, and signing in carries that over. Drawn by game/Onboarding.tsx.
import { emit, on } from '../core/events';
import { S } from '../core/state';
import { store } from '../core/storage';
import { tickUpgrade } from '../towers/upgrades';
import { bridge } from '../app/bridge';
import { markOnboarded } from '../online/api';
import { online, onUserChange } from '../online/client';
import { view } from './view';

export type Step = 'coins' | 'place' | 'tower' | 'upgrade' | 'watchTower' | 'house' | 'houseUpgrade' | 'watchHouse' | 'waves' | 'done';

const KEY = 'onboarded';
/** Enough to buy a Dot and an upgrade for it and for the house, on the practice map. */
const PRACTICE_COINS = 30;

export const tutorial = { step: null as Step | null };

/** Whether the tutorial is on (the sim holds still, the tray offers only the Dot). */
export const tutorialActive = (): boolean => tutorial.step !== null;

function go(step: Step): void {
  tutorial.step = step;
  emit('changed');
}

/** At the start of a run: the tutorial, if this device hasn't seen it. */
/** Seen on this device, or on the account. */
const seen = (): boolean => !!store.getItem(KEY) || !!online.profile?.onboarded;

/** Signed in, seen here but not yet on the account (played the tutorial as a guest): the account learns it. */
export function syncTutorialSeen(): void {
  if (!online.user || !online.profile || online.profile.onboarded || !store.getItem(KEY)) return;
  online.profile.onboarded = true;
  void markOnboarded().catch(() => (online.profile && (online.profile.onboarded = false)));
}

// signing in after playing the tutorial as a guest
onUserChange(syncTutorialSeen);

export function maybeStartTutorial(): void {
  syncTutorialSeen();
  if (tutorial.step || seen() || S.tick > 0 || S.log.length) return;
  S.devUsed = true; // a practice map: never posted
  S.coins = PRACTICE_COINS;
  go('coins');
}

/** Done or skipped: never again on this device, and the first real run starts on a fresh map. */
export function endTutorial(): void {
  tutorial.step = null;
  store.setItem(KEY, '1');
  syncTutorialSeen();
  bridge.newGame?.();
  emit('changed');
}

/** The steps with nothing to do but read: on to the next. */
export function nextTutorialStep(): void {
  if (tutorial.step === 'coins') go('place');
  else if (tutorial.step === 'waves') go('done');
}

/** Per frame while it shows: upgrades build (the rest of the sim holds still). */
export function tickTutorial(dt: number): void {
  if (!tutorialActive()) return;
  tickUpgrade(S.depot, dt);
  for (const t of S.towers) tickUpgrade(t, dt);
}

const placedTower = () => S.towers[S.towers.length - 1];

on('placed', () => tutorial.step === 'place' && go('tower'));
on('upgradeDone', () => {
  if (tutorial.step === 'watchTower') go('house');
  else if (tutorial.step === 'watchHouse') go('waves');
});
on('healed', () => tutorial.step === 'houseUpgrade' && go('waves')); // more health is instant: nothing to watch
// the menus open and close, and upgrades start, through 'changed'
on('changed', () => {
  const s = tutorial.step;
  const t = placedTower();
  if (s === 'tower' && t && view.pick === t) go('upgrade');
  else if (s === 'upgrade' && t?.job) go('watchTower');
  else if (s === 'upgrade' && view.pick !== t) go('tower'); // closed without buying: tap it again
  else if (s === 'house' && view.pick === S.depot) go('houseUpgrade');
  else if (s === 'houseUpgrade' && S.depot.job) go('watchHouse');
  else if (s === 'houseUpgrade' && view.pick !== S.depot) go('house');
});
