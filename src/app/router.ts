// Every screen has its own URL, and the URL follows the screens: the top open overlay decides the path, and
// opening the app on a path (or going back and forward) opens that screen.
//   /             the menu (start)        /leaderboard   the board
//   /play         the game (and game over) /about        about
//   /stats        the player's runs        /profile      the profile (/sign-in for a guest)
// The public tuning page is its own HTML page (tuning.html, /tuning). The user menu (top right) shows on every
// screen but the game itself.
import { S } from '../core/state';
import { openAccount, openStats } from '../online/account';
import { openBoard } from '../online/board';
import { online, onUserChange } from '../online/client';
import { $ } from '../ui/dom';
import { Overlay } from '../ui/overlay';

/** Overlays stacked over the menu, topmost first; `leave` (the pause dialog) and `over` belong to the game. */
const ORDER = ['acct', 'stats', 'board', 'about', 'leave', 'over', 'start'] as const;
type Screen = (typeof ORDER)[number] | null;

const top = (): Screen => ORDER.find((id) => Overlay.isOpen(id)) ?? null;

function pathFor(s: Screen): string {
  switch (s) {
    case 'acct':
      return online.user ? '/profile' : '/sign-in';
    case 'stats':
      return '/stats';
    case 'board':
      return '/leaderboard';
    case 'about':
      return '/about';
    case 'start':
      return '/';
    default:
      return '/play'; // the game, paused or over
  }
}

const OPEN: Record<string, () => void> = {
  '/leaderboard': () => void openBoard(),
  '/about': () => Overlay.open('about'),
  '/stats': openStats,
  '/profile': openAccount,
  '/sign-in': openAccount,
};

let applying = false;

/** Puts the URL (and the user menu) in step with the screens. */
function sync(replace = false): void {
  const s = top();
  $('user').hidden = !s || s === 'leave';
  const path = pathFor(s);
  if (path === location.pathname) return;
  const url = path + location.search; // keeps ?seed= and the like
  if (replace || applying) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
}

/** Opens the screen for `path`: the game, or the menu with that screen over it. */
function apply(path: string, newGame: () => void): void {
  applying = true;
  try {
    if (path === '/play') {
      for (const id of ORDER) if (id !== 'over') Overlay.close(id);
      if (S.phase === 'over') Overlay.open('over');
      return;
    }
    if (S.phase === 'over') newGame(); // leaving a finished run: a fresh map waits behind the menu
    Overlay.toMenu();
    OPEN[path]?.();
  } finally {
    applying = false;
    sync(true);
  }
}

export function initRouter(newGame: () => void): void {
  Overlay.onChange(() => sync());
  onUserChange(() => sync(true)); // /sign-in ⇄ /profile as the session comes and goes
  addEventListener('popstate', () => apply(location.pathname, newGame));
  Overlay.still(() => apply(location.pathname, newGame)); // the first screen is there at once, no fade
}
