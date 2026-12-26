// Who is playing, read on the server from the session cookie: sent with the first page so it renders signed in
// (no Guest → name flash), and asked again after signing in or out.
import { createServerFn } from '@tanstack/react-start';
import { getCookie } from '@tanstack/react-start/server';
import { currentUser } from '../auth/auth.server';
import { profileOf } from './profile.server';

export interface Profile {
  display_name: string;
  best_road: number;
  role: string | null;
  /** Finished or skipped the first-run tutorial (on any device). */
  onboarded: boolean;
}

export interface SessionUser {
  id: string;
  /** null for a guest. */
  email: string | null;
  /** A guest account, made on this device: on the board, but only here until they sign in by email. */
  guest: boolean;
  /** Signed in by email within the last minutes: when (ms), and whether that made the account. */
  signIn: { at: number; created: boolean } | null;
}

export interface SessionData {
  user: SessionUser | null;
  profile: Profile | null;
  /** This device's best road, from the `roadBest` cookie. */
  best: number;
  /** The database couldn't be asked: who is playing isn't known, not nobody. */
  down?: true;
}

export const NOBODY: SessionData = { user: null, profile: null, best: 0 };

export const fetchSession = createServerFn({ method: 'GET' }).handler(async (): Promise<SessionData> => {
  const best = Number(getCookie('roadBest')) || 0;
  try {
    const user = await currentUser();
    if (!user) return { user: null, profile: null, best };
    return { user, profile: await profileOf(user.id), best };
  } catch (e) {
    console.error('[session]', e);
    return { user: null, profile: null, best, down: true }; // database unreachable: render as a guest
  }
});
