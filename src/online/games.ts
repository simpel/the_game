// Game Center and Play Games (the apps): the player's best road and achievements go there once the server has verified
// them. Road's own leaderboard stays the real one. A player who isn't signed in there is never asked to, except by
// tapping one of our buttons (ui/GamesButton.tsx).
import { device } from '../platform/device';
import { online } from './client';
import { myFeats } from './feats';

/** What was last taken, so the same isn't sent again while the app is open. */
let sent = '';

/** Sends what is new. Quietly nothing when offline or not signed in there: the next start or run brings it. */
export async function reportGames(): Promise<void> {
  const games = device.app?.games;
  if (!games || !online.user || !(await games.signedIn())) return;
  const feats = await myFeats();
  if (!feats || (!feats.best && !feats.done.length)) return;
  const key = JSON.stringify(feats);
  if (key === sent) return;
  await games.report(feats.best, feats.done);
  sent = key;
}

export type GamesView = 'board' | 'feats';

/** Opens the phone's own leaderboard or achievements, signing the player in first. False: they aren't, or won't. */
export async function openGames(view: GamesView): Promise<boolean> {
  const games = device.app!.games!;
  if (!(await games.signIn())) return false;
  await reportGames().catch(() => {}); // so what they see is up to date
  await games.open(view);
  return true;
}
