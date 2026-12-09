// Which Supabase the browser talks to. Online by default; in dev, `pnpm db:start` writes
// .env.development.local with the local stack, which is then used unless the dev floater switched to online.
// Production builds never read that file, so they always use the online project.
import { SB_KEY, SB_URL } from '../config/supabase';
import { store } from '../core/storage';

export interface Backend {
  name: 'local' | 'online';
  url: string;
  key: string;
}

const ONLINE: Backend = { name: 'online', url: SB_URL, key: SB_KEY };
const LOCAL: Backend | null =
  import.meta.env.DEV && import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_KEY
    ? { name: 'local', url: import.meta.env.VITE_SUPABASE_URL, key: import.meta.env.VITE_SUPABASE_KEY }
    : null;
const KEY = 'devBackend';

/** True when a local stack is configured (dev only). */
export const hasLocal = !!LOCAL;

export function backend(): Backend {
  return LOCAL && store.getItem(KEY) !== 'online' ? LOCAL : ONLINE;
}

/** Switches backend and reloads: the client, session and cached tuning all belong to one backend. */
export function setBackend(name: Backend['name']): void {
  store.setItem(KEY, name);
  location.reload();
}
