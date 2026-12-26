// Between the routes (React, rendered on the server too) and the game (browser only, loaded after hydration).
// The routes say which screen is showing; the game reads it to know when to hold still.

import type { Challenge } from '../online/challenge';

/** The path showing (`/play` is the game itself), and whether the pause dialog is open over it. */
export const ui = { path: '/', leave: false };

/** Filled in by the game once it is loaded. */
export const bridge = {
  /** A fresh map: a challenge's, or a new one of the player's own (behind the menu). */
  newGame: null as null | ((challenge?: Challenge) => void),
  /** A challenge picked before the game had loaded: its first map is that one. */
  challenge: null as Challenge | null,
  /** One step back within the game (the apps' back, ui/back.ts); false when there is none left to take. */
  back: null as null | (() => boolean),
  /** Holds the run still, as the time menu's Pause does (the app went to the background). */
  pause: null as null | (() => void),
};
