import type { Feat } from '../online/feats';

// The names Game Center and Play Games know our leaderboard and achievements by (docs/games.md). Ours to choose at
// Apple; Google makes its own up.

type Ids = { board: string; feats: Record<Feat, string> };

const APPLE = 'se.joelsanden.road.';

export const IOS_GAMES: Ids = {
  board: `${APPLE}longest_road`,
  feats: {
    first: `${APPLE}first`, road100: `${APPLE}road100`, road200: `${APPLE}road200`, wave10: `${APPLE}wave10`,
    wave25: `${APPLE}wave25`, clean10: `${APPLE}clean10`, kills1000: `${APPLE}kills1000`, season: `${APPLE}season`,
  },
};

/** Empty until the game is set up in Play Console: nothing is offered on Android then. tools/appBundle.ts checks that
 *  these and the project's number (android/app/src/main/res/values/games.xml) come together. */
export const ANDROID_GAMES: Ids = {
  board: '',
  feats: { first: '', road100: '', road200: '', wave10: '', wave25: '', clean10: '', kills1000: '', season: '' },
};
