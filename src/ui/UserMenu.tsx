// The user menu, top right on every screen but the game itself: who is playing (initial and name, or Guest) and
// Stats · Profile · Sign out, or Stats · Sign in for a guest.
import { Link, useLocation } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { S } from '../core/state';
import { online, signOut } from '../online/client';
import { useGameTick, useOnline } from './hooks';
import { ChevronDown } from './Glyphs';

export const displayName = (o: Pick<typeof online, 'user' | 'profile'>): string =>
  o.profile?.display_name || o.user?.email?.split('@')[0] || 'Player';

export function UserMenu() {
  const acct = useOnline();
  useGameTick();
  const path = useLocation({ select: (l) => l.pathname });
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent): void => void (box.current?.contains(e.target as Node) || setOpen(false));
    addEventListener('pointerdown', close);
    return () => removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => setOpen(false), [path]);
  // the game hides it, unless the run is over
  if (path === '/play' && S?.phase !== 'over') return null;
  const name = acct.user ? displayName(acct) : 'Guest';
  return (
    <div id="user" ref={box}>
      <button id="userBtn" type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span id="userAv">{name.slice(0, 1).toUpperCase()}</span>
        <span id="userName">{name}</span>
        <ChevronDown />
      </button>
      {open && (
        <div id="userDrop" role="menu">
          <Link to="/stats" role="menuitem">Stats</Link>
          <Link to={acct.user ? '/profile' : '/sign-in'} role="menuitem">{acct.user ? 'Profile' : 'Sign in'}</Link>
          {acct.user && (
            <button type="button" role="menuitem" onClick={() => void signOut()}>
              Sign out
            </button>
          )}
        </div>
      )}
    </div>
  );
}
