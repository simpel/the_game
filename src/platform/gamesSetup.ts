import type { Feat } from '../online/feats';

// The names Game Center knows our leaderboard and achievements by: ours to choose, never to change (docs/games.md).

const ID = 'se.joelsanden.road.';

export const BOARD = `${ID}longest_road`;
export const FEATS: Record<Feat, string> = {
  first: `${ID}first`, road100: `${ID}road100`, road200: `${ID}road200`, wave10: `${ID}wave10`,
  wave25: `${ID}wave25`, clean10: `${ID}clean10`, kills1000: `${ID}kills1000`, weekly: `${ID}weekly`,
};
