// The first-run tutorial, on the player's first run itself: coins, placing the Dot, upgrading it and watching it
// build, the same for the house, then the waves; Start carries on with that run as it is. The game holds still
// while the tutorial asks for something (app/game.ts `frozen`) and runs during the two "watch it build" steps, so
// the upgrades build in real steps and the run replays like any other. Seen is stored on the account
// (profiles.onboarded_at) for signed-in players, so they get it once on any device; a guest's browser keeps it in
// localStorage, carried to the account on sign-in. Skip ends it. Drawn by game/Onboarding.tsx.
import { emit, on } from '../core/events';
import { S } from '../core/state';
import { store } from '../core/storage';
import { markOnboarded } from '../online/api';
import { online, onUserChange } from '../online/client';
import { view } from './view';

export type Step = 'coins' | 'place' | 'tower' | 'upgrade' | 'watchTower' | 'house' | 'houseUpgrade' | 'watchHouse' | 'waves' | 'done';

const KEY = 'onboarded';

export const tutorial = { step: null as Step | null };

/** Whether the tutorial is on (the build menu offers only the Dot, and only while it asks for one). */
export const tutorialActive = (): boolean => tutorial.step !== null;

/** Whether it holds the game still: always, except while an upgrade builds. */
export const tutorialHolds = (): boolean => tutorialActive() && tutorial.step !== 'watchTower' && tutorial.step !== 'watchHouse';

function go(step: Step): void {
  tutorial.step = step;
  emit('changed');
}

/** At the start of a run: the tutorial, if this device hasn't seen it. */
/** Seen on this device, or on the account. */
const seen = (): boolean => !!store.getItem(KEY) || !!online.profile?.onboarded;

/** Signed in, seen here but not yet on the account (played the tutorial as a guest): the account learns it. */
function syncTutorialSeen(): void {
  if (!online.user || !online.profile || online.profile.onboarded || !store.getItem(KEY)) return;
  online.profile.onboarded = true;
  void markOnboarded().catch(() => (online.profile && (online.profile.onboarded = false)));
}

// signing in after playing the tutorial as a guest
onUserChange(syncTutorialSeen);

export function maybeStartTutorial(): void {
  syncTutorialSeen();
  if (tutorial.step || seen() || S.tick > 0 || S.log.length) return;
  go('coins'); // the start coins cover a Dot, its upgrade and the house's
}

/** Done or skipped: never again (for this player, or this browser), and the run carries on as it is. */
export function endTutorial(): void {
  tutorial.step = null;
  store.setItem(KEY, '1');
  syncTutorialSeen();
  emit('changed');
}

/** The steps with nothing to do but read: on to the next. */
export function nextTutorialStep(): void {
  if (tutorial.step === 'coins') go('place');
  else if (tutorial.step === 'waves') go('done');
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
  if (!s) return; // before the first map there are no towers to look at either
  const t = placedTower();
  if (s === 'tower' && t && view.pick === t) go('upgrade');
  else if (s === 'upgrade' && t?.job) go('watchTower');
  else if (s === 'upgrade' && view.pick !== t) go('tower'); // closed without buying: tap it again
  else if (s === 'house' && view.pick === S.depot) go('houseUpgrade');
  else if (s === 'houseUpgrade' && S.depot.job) go('watchHouse');
  else if (s === 'houseUpgrade' && view.pick !== S.depot) go('house');
});
