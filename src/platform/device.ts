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
  /** Android: to the home screen, the app staying as it is. */
  leave(): void;
}

export const device = {
  platform: 'web' as 'web' | 'ios' | 'android',
  app: null as NativeApp | null,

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
