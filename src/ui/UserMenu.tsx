// The user menu, top right on every screen but the game itself: who is playing (initial and name) and
// Stats · Profile · Sign out (a guest: Sign in, to play on more devices). Before the device has an account at all,
// just Sign in.
import { Link, useLocation } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { S } from '../core/state';
import { online, signOut } from '../online/client';
import { useBack } from './back';
import { useGameTick, useOnline } from './hooks';
import { ChevronDown } from 'lucide-react';

const displayName = (o: Pick<typeof online, 'user' | 'profile'>): string =>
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
  useBack(open, () => setOpen(false));
  // the game hides it, unless the run is over
  if (path === '/play' && S?.phase !== 'over') return null;
  // no account on this device yet (it is being made): just the way in
  if (!acct.user)
    return (
      <div id="user">
        <Link id="userBtn" className="signIn" to="/sign-in">
          Sign in
        </Link>
      </div>
    );
  const name = displayName(acct);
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
          <Link to="/profile" role="menuitem">Profile</Link>
          {acct.user.guest ? (
            <Link to="/sign-in" role="menuitem">Sign in</Link>
          ) : (
            <button type="button" role="menuitem" onClick={() => void signOut()}>
              Sign out
            </button>
          )}
        </div>
      )}
    </div>
  );
}
