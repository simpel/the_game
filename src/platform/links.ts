// The website's pages that open in the app when it is installed: shared runs, challenges, the weekly one. Signing in is
// not one of them: the link signs in the browser it opens in, and the app asks for the code.
// The phones check that app and website belong together with two files the website serves (routes/[.]well-known).
import { SITE } from '../app/site';

export const APP_ID = 'se.joelsanden.road'; // also in capacitor.config.ts
export const APP_LINKS = ['/r/*', '/c/*', '/weekly', '/season']; // /season: its old address

/** The screen a link from outside opens, or null for one that isn't the app's to open. */
export function linkPath(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.origin !== SITE) return null;
  return /^\/(weekly|season|[rc]\/[\w-]+)$/.test(u.pathname) ? u.pathname : null;
}
