import type { Provider } from '../auth/signInIds';
import type { Feat } from '../online/feats';

// What the device does for the game, one call each: the website's way here, the phone's own in the apps
// (native.ts replaces these before the game loads). The game calls this and never asks which platform it is on.

/** Game moments you can feel (core/events). */
export type Haptic = 'placed' | 'unlocked' | 'upgradeDone' | 'hurt' | 'gameOver';

/** `none`: there is no share sheet here. `closed`: the player closed it, which is no error. */
export type Shared = 'sent' | 'closed' | 'none' | 'failed';

/** What only an installed app has. */
export interface NativeApp {
  /** Android's system back. */
  onBack(fn: () => void): void;
  /** Leaving for the background (false) and coming back (true). */
  onActive(fn: (active: boolean) => void): void;
  /** A link to the website that opened the app: its path. */
  onLink(fn: (path: string) => void): void;
  keepAwake(on: boolean): void;
  /** Who the phone itself can sign in with. */
  signInWith: Provider[];
  /** The phone's own sign-in sheet: a token for the server to check (and Apple's one-time code), or null when the
   *  player closed it. */
  signIn(provider: Provider): Promise<{ token: string; nonce: string; code?: string } | null>;
  /** Notifications; null when this build can't. */
  push: null | {
    /** `ask`: puts the phone's own question to the player, if it hasn't been answered. */
    permission(ask: boolean): Promise<'granted' | 'denied' | 'prompt'>;
    /** What Apple or Google know this phone by. */
    token(): Promise<string>;
    /** A notification was tapped: the screen it is about. */
    onOpen(fn: (path: string) => void): void;
  };
  /** Game Center or Play Games; null when this build isn't set up for it. */
  games: null | {
    signedIn(): Promise<boolean>;
    /** Signs in, with the phone's own question if it takes one. False: the player isn't. */
    signIn(): Promise<boolean>;
    /** The best road and every achievement earned. Signed in only, like `open`. */
    report(best: number, done: Feat[]): Promise<void>;
    open(view: 'board' | 'feats'): Promise<void>;
  };
  /** Android: to the home screen, the app staying as it is. */
  leave(): void;
}

/** A newer bundle of the game, fetched in the background (update.ts). */
export interface Updates {
  /** `ready`: fetched, waiting to take over. `store`: it needs a newer app from the store. */
  state: 'none' | 'ready' | 'store';
  /** The rules it plays by. */
  sim: string;
  /** Looks for one, at most every few minutes unless `now`. */
  check(now?: boolean): void;
  /** Starts it, opening at `path`. */
  apply(path: string): void;
  /** Where the update that just took over was told to open, once. */
  openAt(): string | null;
  onChange(fn: () => void): () => void;
  /** The game has drawn its first frame: this bundle works. */
  started(): void;
}

export const device = {
  platform: 'web' as 'web' | 'ios' | 'android',
  app: null as NativeApp | null,
  updates: null as Updates | null,

  haptic(kind: Haptic): void {
    if (kind === 'hurt') navigator.vibrate?.(30);
  },

  async share(text: string, file?: File): Promise<Shared> {
    if (!navigator.share) return 'none';
    try {
      await navigator.share(file && navigator.canShare?.({ files: [file] }) ? { files: [file], text } : { text });
      return 'sent';
    } catch (e) {
      return (e as Error).name === 'AbortError' ? 'closed' : 'failed';
    }
  },

  copy: (text: string): Promise<void> => navigator.clipboard.writeText(text),
};
