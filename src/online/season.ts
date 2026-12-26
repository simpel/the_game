import { SIM_VERSION } from '../sim/version';

/** The id of a season's map (`challenges`) under these rules. */
export const seasonMap = (season: number): string => `s${season}-${SIM_VERSION}`;
