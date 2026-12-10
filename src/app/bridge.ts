// Between the routes (React, rendered on the server too) and the game (browser only, loaded after hydration).
// The routes say which screen is showing; the game reads it to know when to hold still.

/** The path showing (`/play` is the game itself), and whether the pause dialog is open over it. */
export const ui = { path: '/', leave: false };

/** Filled in by the game once it is loaded. */
export const bridge = {
  /** A fresh map behind the menu. */
  newGame: null as null | (() => void),
};
